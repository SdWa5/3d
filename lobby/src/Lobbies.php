<?php

declare(strict_types=1);

namespace App\Lobby;

/**
 * All lobbies: the open ones, which fill up one after the other, and the private ones, which open by a key.
 *
 * Whoever makes a private lobby brings its secret, and the keys for the other roles follow from it. So its links lead
 * into the same lobby again after a restart of the server or a long break, as soon as its owner comes back.
 */
final class Lobbies
{
    /** A secret and a key are 16 bytes that nobody guesses, written for an address. */
    private const KEY = '/^[A-Za-z0-9_-]{22}$/D';

    /** So many private walls wait for somebody to come back. Of more, the one that waits the longest is forgotten. */
    private const MOST_WAITING = 100;

    /** @var array<int|string, Lobby> the open ones by a number, the private ones by their secret */
    private array $lobbies = [];

    /** @var array<string, array{string, Role}> what each key opens */
    private array $doors = [];

    /** @return array{int, int} the number of an open lobby and the place there */
    public function enter(int $now): array
    {
        $number = 0;
        do {
            ++$number;
            $this->lobbies[$number] ??= new Lobby($now);
            $place = $this->lobbies[$number]->enter();
        } while (null === $place);

        return [$number, $place];
    }

    /** How many people are in the open lobbies. */
    public function inOpen(): int
    {
        $open = array_filter($this->lobbies, is_int(...), ARRAY_FILTER_USE_KEY);

        return array_sum(array_map(static fn (Lobby $lobby): int => count($lobby->people()), $open));
    }

    /**
     * Opens a private lobby, or finds it when it is there already.
     *
     * @return bool false when that is no secret
     */
    public function open(mixed $secret, int $now): bool
    {
        if (!is_string($secret) || 1 !== preg_match(self::KEY, $secret)) {
            return false;
        }
        if (!isset($this->doors[$secret])) {
            $this->makeRoom();
            $this->lobbies[$secret] = new Lobby($now, true);
            foreach ([Role::Owner->value => $secret] + self::keys($secret) as $role => $key) {
                $this->doors[$key] = [$secret, Role::from($role)];
            }
        }

        return true;
    }

    /** @return ?array{string, Role} the private lobby that a key opens, and as who */
    public function behind(mixed $key): ?array
    {
        return is_string($key) ? $this->doors[$key] ?? null : null;
    }

    /** @return array<string, string> the key for each role but the owner */
    public static function keys(string $secret): array
    {
        $keys = [];
        foreach ([Role::Editor, Role::Player, Role::Spectator] as $role) {
            $bytes = substr(hash_hmac('sha256', $role->value, $secret, true), 0, 16);
            $keys[$role->value] = rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
        }

        return $keys;
    }

    public function get(int|string $id): Lobby
    {
        return $this->lobbies[$id];
    }

    /** Forgets a lobby. The links of a private one open nothing until its owner comes back. */
    public function close(int|string $id): void
    {
        unset($this->lobbies[$id]);
        $this->doors = array_filter($this->doors, static fn (array $door): bool => $door[0] !== $id);
    }

    /**
     * Once a second.
     *
     * @return list<int|string> the lobbies that start afresh now
     */
    public function tick(int $now): array
    {
        $afresh = [];
        foreach ($this->lobbies as $id => $lobby) {
            if ($lobby->isOver($now)) {
                $this->close($id);
            } elseif ($lobby->startAfresh($now)) {
                $afresh[] = $id;
            }
        }

        return $afresh;
    }

    /** @return iterable<int|string, array<int, ?list<float|int|string>>> who has moved in which lobby since the last time */
    public function moved(): iterable
    {
        foreach ($this->lobbies as $id => $lobby) {
            $moved = $lobby->moved();
            if ([] !== $moved) {
                yield $id => $moved;
            }
        }
    }

    private function makeRoom(): void
    {
        $waiting = [];
        foreach ($this->lobbies as $id => $lobby) {
            if (is_string($id) && null !== $lobby->emptySince()) {
                $waiting[$id] = $lobby->emptySince();
            }
        }
        asort($waiting);
        foreach (array_slice(array_keys($waiting), 0, max(0, count($waiting) + 1 - self::MOST_WAITING)) as $id) {
            $this->close($id);
        }
    }
}
