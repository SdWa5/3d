<?php

declare(strict_types=1);

/*
 * The lobbies of the 3D builder. Everything is held in memory: nothing about anybody is written down, and a restart
 * begins with no lobby. Whoever connects to /live?open gets a place in the first open lobby that has one free. At
 * /live?private a key comes first, and in a message, because an address ends up in logs. A page from before 0.187.0
 * connects to /live, which is the open lobby without figures.
 *
 * It hears   {"key": "...", "open": true}   the way into a private lobby. With `open` the key is the secret of its
 *                                           owner, and a lobby that is not there begins
 *            {"count": true}                at the door of a private lobby: how many are in the open ones, and no way in
 *            {"rows": [...], "base": 3}     the wall after an edit made on revision 3, without `base` another wall
 *            {"back": true}                 somebody wants the wall before this one
 *            {"holds": "p5"}                the item somebody has selected, or null
 *            {"at": [1, -4, 0, 3.1, "stand"]}   where somebody walks, see Lobby::step, or null
 *            {"close": true}                the owner ends the lobby
 * It says    {"place": 2, "places": 16, "role": "editor", "revision": 4, "round": 1, "ends_s": 3100, "rows": [...]}
 *                                           the newest wall, with place and role only at the start, and for an owner
 *                                           `keys` for the links. Whoever sent a wall gets `mine`: true without the
 *                                           rows when it was taken, else false with the newest
 *            {"people": {"0": null, "2": "p5"}}   who is there and what they hold
 *            {"figures": {"2": [1, -4, 0, 3.1, "stand"], "5": null}}   who has moved
 *            {"here": 3}                    that number, and the connection ends
 *            {"shut": true}                 no lobby has this key now
 *            {"refused": "...", "over": true}     a wall that is not taken, with `over` when the connection ends
 */

use App\Lobby\Lobbies;
use App\Lobby\Lobby;
use App\Lobby\Role;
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
/** How often the others see somebody walk. The page glides in between. */
const STEP_S = 0.2;
const PING_S = 20;
/** Three pings without an answer. */
const SILENT_S = 65;

$origin = getenv('ORIGIN') ?: 'https://3d.sdwa5.org';
$lobbies = new Lobbies();
$server = new Worker('websocket://0.0.0.0:'.(getenv('PORT') ?: '8080'));

$say = static function (TcpConnection $person, array $message): void {
    $person->send(json_encode($message, JSON_THROW_ON_ERROR | JSON_PRESERVE_ZERO_FRACTION));
};
/** Tells everybody in a lobby but one. */
$tell = static function (int|string $lobby, array $message, ?TcpConnection $but = null) use ($server, $say): void {
    foreach ($server->connections as $person) {
        if ($person !== $but && $lobby === ($person->context->lobby ?? null)) {
            $say($person, $message);
        }
    }
};
$tellPeople = static function (int|string $lobby) use ($lobbies, $tell): void {
    $tell($lobby, ['people' => (object) $lobbies->get($lobby)->people()]);
};
$end = static function (TcpConnection $person, string $reason): void {
    // Whatever still comes from there is not heard any more.
    unset($person->context->address);
    $person->close(json_encode(['refused' => $reason, 'over' => true], JSON_THROW_ON_ERROR));
};
$welcome = static function (TcpConnection $person, int|string $id, int $place, Role $role) use ($lobbies, $say, $tellPeople): void {
    $lobby = $lobbies->get($id);
    $person->context->lobby = $id;
    $person->context->place = $place;
    $person->context->role = $role;
    $say($person, ['place' => $place, 'places' => Lobby::PLACES, 'role' => $role->value]
        + (Role::Owner === $role ? ['keys' => Lobbies::keys((string) $id)] : [])
        + $lobby->state(time()));
    if ([] !== $lobby->figures() && $person->context->seesFigures) {
        $say($person, ['figures' => (object) $lobby->figures()]);
    }
    $tellPeople($id);
};

$server->onConnect = static function (TcpConnection $person): void {
    $person->maxPackageSize = LARGEST_MESSAGE;
    $person->context->heardAt = time();
    $person->context->messages = 0;
    $person->context->countedFrom = 0;
};

$server->onWebSocketConnect = static function (TcpConnection $person, Request $request) use ($origin, $server, $lobbies, $welcome, $end): void {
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
    $door = $request->queryString();
    $person->context->seesFigures = '' !== $door;
    if ('private' !== $door) {
        [$number, $place] = $lobbies->enter(time());
        $welcome($person, $number, $place, Role::Editor);
    }
};

/** Somebody at the door of a private lobby. */
$knock = static function (TcpConnection $person, array $message) use ($lobbies, $welcome, $end): void {
    if (true === ($message['count'] ?? null)) {
        $person->close(json_encode(['here' => $lobbies->inOpen()], JSON_THROW_ON_ERROR));

        return;
    }
    $key = $message['key'] ?? null;
    if (true === ($message['open'] ?? null)) {
        $lobbies->open($key, time());
    }
    $found = $lobbies->behind($key);
    if (null === $found) {
        $person->close(json_encode(['shut' => true], JSON_THROW_ON_ERROR));

        return;
    }
    [$id, $role] = $found;
    $place = $lobbies->get($id)->enter();
    if (null === $place) {
        $end($person, sprintf('This lobby is full, it takes %d people', Lobby::PLACES));

        return;
    }
    $welcome($person, $id, $place, $role);
};

$server->onWebSocketPong = static function (TcpConnection $person): void {
    $person->context->heardAt = time();
};

$server->onMessage = static function (TcpConnection $person, string $text) use ($server, $lobbies, $knock, $say, $tell, $tellPeople, $end): void {
    $now = time();
    $about = $person->context;
    if (!isset($about->address)) {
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

    $message = json_decode($text, true, 8);
    if (!is_array($message)) {
        return;
    }
    if (!isset($about->lobby)) {
        $knock($person, $message);

        return;
    }
    $lobby = $lobbies->get($about->lobby);
    if ((isset($message['rows']) || isset($message['back'])) && !$about->role->builds()) {
        $say($person, ['refused' => 'Only an editor changes this rig']);
    } elseif (isset($message['rows'])) {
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
    } elseif (isset($message['close']) && Role::Owner === $about->role) {
        $closed = $about->lobby;
        foreach ($server->connections as $other) {
            if ($closed === ($other->context->lobby ?? null)) {
                unset($other->context->lobby);
                $end($other, 'Whoever made this lobby has closed it');
            }
        }
        $lobbies->close($closed);
    } elseif (array_key_exists('holds', $message) && $about->role->isSeen() && $lobby->hold($about->place, $message['holds'])) {
        $tellPeople($about->lobby);
    } elseif (array_key_exists('at', $message) && $about->role->isSeen()) {
        $lobby->step($about->place, $message['at']);
    }
};

$server->onClose = static function (TcpConnection $person) use ($lobbies, $tellPeople): void {
    $id = $person->context->lobby ?? null;
    if (null !== $id) {
        // Before the others are told, because this one is still listed as connected.
        unset($person->context->lobby);
        $lobbies->get($id)->leave($person->context->place, time());
        $tellPeople($id);
    }
};

$server->onWorkerStart = static function () use ($server, $lobbies, $say, $tell): void {
    Timer::add(1, static function () use ($lobbies, $tell): void {
        $now = time();
        foreach ($lobbies->tick($now) as $id) {
            $tell($id, $lobbies->get($id)->state($now));
        }
    });
    Timer::add(STEP_S, static function () use ($server, $lobbies, $say): void {
        foreach ($lobbies->moved() as $id => $moved) {
            foreach ($server->connections as $person) {
                if ($id === ($person->context->lobby ?? null) && $person->context->seesFigures) {
                    $say($person, ['figures' => (object) $moved]);
                }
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
