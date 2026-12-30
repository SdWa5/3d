<?php

declare(strict_types=1);

namespace App\Lobby;

/** What somebody may do in a lobby. In the open one everybody is an editor. */
enum Role: string
{
    /** Whoever made a private lobby. Gives out its links and closes it. */
    case Owner = 'owner';
    case Editor = 'editor';
    /** Walks through the room with a figure and changes nothing. */
    case Player = 'player';
    /** Looks, and nobody sees where. */
    case Spectator = 'spectator';

    public function builds(): bool
    {
        return self::Owner === $this || self::Editor === $this;
    }

    public function isSeen(): bool
    {
        return self::Spectator !== $this;
    }
}
