<?php

declare(strict_types=1);

/*
 * The open lobby of the 3D builder. Whoever connects gets a place in the first lobby that has one free. Everything is
 * held in memory: nothing about anybody is written down, and a restart begins with an empty lobby.
 *
 * It hears   {"rows": [...], "base": 3}   the wall after an edit made on revision 3, without `base` another wall
 *            {"holds": "p5"}              the item somebody has selected, or null
 *            {"back": true}               somebody wants the wall before this one
 * It says    {"place": 2, "places": 16, "revision": 4, "round": 1, "ends_s": 3100, "rows": [...]}
 *                                         the newest wall, with the place only at the start. Whoever sent a wall gets
 *                                         `mine`: true without the rows when it was taken, else false with the newest
 *            {"people": {"0": null, "2": "p5"}}   who is there and what they hold
 *            {"refused": "...", "over": true}     a wall that is not taken, with `over` when the connection ends
 */

use App\Lobby\Lobby;
use Workerman\Connection\TcpConnection;
use Workerman\Protocols\Http\Request;
use Workerman\Timer;
use Workerman\Worker;

require __DIR__.'/vendor/autoload.php';

/** 200 items have ca. 20 kB. */
const LARGEST_MESSAGE = 65536;
const MOST_PEOPLE = 320;
/** A crew behind one connection to the internet has one address. */
const MOST_PER_ADDRESS = 24;
/** Nobody presses faster than this for ten seconds. */
const MOST_MESSAGES = 100;
const MESSAGES_PER_S = 10;
const PING_S = 20;
/** Three pings without an answer. */
const SILENT_S = 65;

$origin = getenv('ORIGIN') ?: 'https://3d.sdwa5.org';
/** @var array<int, Lobby> $lobbies */
$lobbies = [];
$server = new Worker('websocket://0.0.0.0:'.(getenv('PORT') ?: '8080'));

$say = static function (TcpConnection $person, array $message): void {
    $person->send(json_encode($message, JSON_THROW_ON_ERROR | JSON_PRESERVE_ZERO_FRACTION));
};
/** Tells everybody in a lobby but one. */
$tell = static function (int $lobby, array $message, ?TcpConnection $but = null) use ($server, $say): void {
    foreach ($server->connections as $person) {
        if ($person !== $but && $lobby === ($person->context->lobby ?? null)) {
            $say($person, $message);
        }
    }
};
$tellPeople = static function (int $lobby) use (&$lobbies, $tell): void {
    $tell($lobby, ['people' => (object) $lobbies[$lobby]->people()]);
};
$end = static function (TcpConnection $person, string $reason): void {
    $person->close(json_encode(['refused' => $reason, 'over' => true], JSON_THROW_ON_ERROR));
};

$server->onConnect = static function (TcpConnection $person): void {
    $person->maxPackageSize = LARGEST_MESSAGE;
    $person->context->heardAt = time();
    $person->context->messages = 0;
    $person->context->countedFrom = 0;
};

$server->onWebSocketConnect = static function (TcpConnection $person, Request $request) use ($origin, $server, &$lobbies, $say, $tellPeople, $end): void {
    // Another site could else use the lobby through the browsers of its own visitors.
    if ($request->header('origin') !== $origin) {
        $person->close();

        return;
    }
    // Caddy puts the address last. It stays in memory for as long as the connection lasts.
    $addresses = explode(',', $request->header('x-forwarded-for') ?? $person->getRemoteIp());
    $person->context->address = trim(end($addresses));
    $same = array_filter($server->connections, static fn (TcpConnection $other): bool => $person->context->address === ($other->context->address ?? null));
    if (count($server->connections) > MOST_PEOPLE || count($same) > MOST_PER_ADDRESS) {
        $end($person, 'The lobby is full. Try again later');

        return;
    }
    $number = 0;
    do {
        ++$number;
        $lobbies[$number] ??= new Lobby(time());
        $place = $lobbies[$number]->enter();
    } while (null === $place);
    $person->context->lobby = $number;
    $person->context->place = $place;
    $say($person, ['place' => $place, 'places' => Lobby::PLACES] + $lobbies[$number]->state(time()));
    $tellPeople($number);
};

$server->onWebSocketPong = static function (TcpConnection $person): void {
    $person->context->heardAt = time();
};

$server->onMessage = static function (TcpConnection $person, string $text) use (&$lobbies, $say, $tell, $tellPeople, $end): void {
    $now = time();
    $about = $person->context;
    if (!isset($about->lobby)) {
        return;
    }
    $about->heardAt = $now;
    if ($now - $about->countedFrom >= MESSAGES_PER_S) {
        $about->countedFrom = $now;
        $about->messages = 0;
    }
    if (++$about->messages > MOST_MESSAGES) {
        $end($person, 'That was too much at once');

        return;
    }

    $lobby = $lobbies[$about->lobby];
    $message = json_decode($text, true, 8);
    if (isset($message['rows'])) {
        $base = $message['base'] ?? null;
        try {
            $isTaken = $lobby->put($message['rows'], null === $base ? null : (int) $base, $now);
        } catch (InvalidArgumentException $refused) {
            $say($person, ['refused' => $refused->getMessage()]);

            return;
        }
        $state = $lobby->state($now);
        if ($isTaken) {
            $tell($about->lobby, $state, $person);
            unset($state['rows']);
        }
        $say($person, ['mine' => $isTaken] + $state);
    } elseif (isset($message['back'])) {
        if ($lobby->back($now)) {
            $tell($about->lobby, $lobby->state($now));
        }
    } elseif (is_array($message) && array_key_exists('holds', $message) && $lobby->hold($about->place, $message['holds'])) {
        $tellPeople($about->lobby);
    }
};

$server->onClose = static function (TcpConnection $person) use (&$lobbies, $tellPeople): void {
    $number = $person->context->lobby ?? null;
    if (null !== $number) {
        // Before the others are told, because this one is still listed as connected.
        unset($person->context->lobby);
        $lobbies[$number]->leave($person->context->place, time());
        $tellPeople($number);
    }
};

$server->onWorkerStart = static function () use ($server, &$lobbies, $tell): void {
    Timer::add(1, static function () use (&$lobbies, $tell): void {
        $now = time();
        foreach ($lobbies as $number => $lobby) {
            if ($lobby->isOver($now)) {
                unset($lobbies[$number]);
            } elseif ($lobby->startAfresh($now)) {
                $tell($number, $lobby->state($now));
            }
        }
    });
    // A phone that goes out of reach never says so, and would keep its place.
    Timer::add(PING_S, static function () use ($server): void {
        foreach ($server->connections as $person) {
            if (time() - $person->context->heardAt > SILENT_S) {
                $person->destroy();
            } elseif (isset($person->context->lobby)) {
                $person->send("\x89\x00", true);
            }
        }
    });
};

// The container's disk is read-only, and what this prints is its log.
Worker::$pidFile = '/tmp/lobby.pid';
Worker::$statusFile = '/tmp/lobby.status';
Worker::$logFile = '/dev/null';
Worker::runAll();
