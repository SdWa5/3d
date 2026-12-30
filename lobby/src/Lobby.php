<?php

declare(strict_types=1);

namespace App\Lobby;

/**
 * One wall on several screens. Holds the newest wall, who is there and what each of them holds.
 *
 * Every page solves its own edits and sends the whole wall with the revision it started from. An edit made on an older
 * wall is not taken, so that the page makes it again on the newest one and nothing anybody did gets lost.
 *
 * Strangers meet here. Only what a wall is made of gets through, in the shape the builder writes it, and no text that
 * one page could show to another.
 *
 * @phpstan-type Row array<string, mixed>
 */
final class Lobby
{
    /** Each page numbers its new items by its place, so two that add at the same moment never use the same number. */
    public const PLACES = 16;

    /** More than three times the largest listed rig. A browser needs seconds for a wall much larger than this. */
    private const ITEMS = 200;

    /** How long a wall lasts in the open lobby, counted from its first item. */
    private const LASTS_S = 3600;

    /** How long a wall waits for somebody after the last one has left, so that a reload does not end it. */
    private const WAITS_S = 120;

    /** How long a private one waits. Whoever wants it for longer saves it as a file. */
    private const PRIVATE_WAITS_S = 86400;

    /**
     * Older walls that can come back. Each one that was replaced is among them, and while a wall is edited one every few
     * seconds, so that ten minutes of editing push out none.
     */
    private const OLDER = 60;
    private const OLDER_EVERY_S = 10;

    /** Nothing of the project is that far from the middle of the room, and no angle is larger. */
    private const LARGEST_NUMBER = 1000;

    /** What a figure can do, as web/src/body.js names it. */
    private const DOING = ['stand', 'crouch', 'lie', 'slide', 'fall', 'hang', 'climb'];

    private int $revision = 0;

    /** Counts the walls that were put up in the place of another one. An edit for an earlier one means nothing now. */
    private int $round = 0;

    /** @var list<Row> */
    private array $rows = [];

    private ?int $endsAt = null;

    /** @var list<string> packed, because sixty large ones would take some megabytes. The oldest first */
    private array $older = [];
    private int $keptAt = 0;

    /** Which of the older walls is up, or null for one that is not among them. */
    private ?int $shown = null;

    /** @var array<int, ?string> what each place holds */
    private array $people = [];

    /** @var array<int, list<float|int|string>> where the figure of each place is, see `step` */
    private array $figures = [];

    /** @var array<int, true> the places whose figure the others have not seen like that */
    private array $moved = [];

    public function __construct(private int $emptySince, private readonly bool $isPrivate = false)
    {
    }

    /** @return ?int the place, or null when all are taken */
    public function enter(): ?int
    {
        $free = array_diff(range(0, self::PLACES - 1), array_keys($this->people));
        if ([] === $free) {
            return null;
        }
        $place = min($free);
        $this->people[$place] = null;

        return $place;
    }

    public function leave(int $place, int $now): void
    {
        unset($this->people[$place]);
        $this->step($place, null);
        $this->emptySince = $now;
    }

    /** Whether nobody has come back for so long that the wall is forgotten. */
    public function isOver(int $now): bool
    {
        $waits = $this->isPrivate && [] !== $this->rows ? self::PRIVATE_WAITS_S : self::WAITS_S;

        return [] === $this->people && $now - $this->emptySince >= $waits;
    }

    /** Since when nobody is here, or null while somebody is. */
    public function emptySince(): ?int
    {
        return [] === $this->people ? $this->emptySince : null;
    }

    /** @return array<int, ?string> the number of the item that each place holds */
    public function people(): array
    {
        return $this->people;
    }

    /** @return bool whether that is news for the others */
    public function hold(int $place, mixed $id): bool
    {
        $id = self::isNumber($id) ? $id : null;
        if ($id === $this->people[$place]) {
            return false;
        }
        $this->people[$place] = $id;

        return true;
    }

    /**
     * Puts the figure of a place somewhere, or takes it away.
     *
     * @param mixed $at across, back and up in metres, the direction in radians from the back to the right, and what it
     *                  does. Anything else means that nobody walks there
     */
    public function step(int $place, mixed $at): void
    {
        $isFigure = is_array($at) && [0, 1, 2, 3, 4] === array_keys($at) && in_array($at[4], self::DOING, true)
            && [] === array_filter(array_slice($at, 0, 4), static fn (mixed $value): bool => !self::isMeasure($value));
        $at = $isFigure ? $at : null;
        if ($at === ($this->figures[$place] ?? null)) {
            return;
        }
        unset($this->figures[$place]);
        if (null !== $at) {
            $this->figures[$place] = $at;
        }
        $this->moved[$place] = true;
    }

    /** @return array<int, list<float|int|string>> */
    public function figures(): array
    {
        return $this->figures;
    }

    /** @return array<int, ?list<float|int|string>> who has moved since the last time, null for one that is gone */
    public function moved(): array
    {
        $moved = [];
        foreach (array_keys($this->moved) as $place) {
            $moved[$place] = $this->figures[$place] ?? null;
        }
        $this->moved = [];

        return $moved;
    }

    /** @return array{revision: int, round: int, ends_s: ?int, rows: list<Row>} revision 0 means that nobody put up a wall */
    public function state(int $now): array
    {
        return [
            'revision' => $this->revision,
            'round' => $this->round,
            'ends_s' => null === $this->endsAt ? null : max(0, $this->endsAt - $now),
            'rows' => $this->rows,
        ];
    }

    /**
     * Takes a wall.
     *
     * @param ?int $base the revision the wall was made from, or null for one that replaces whatever is there
     *
     * @return bool false when somebody else was faster
     *
     * @throws \InvalidArgumentException when it holds anything a wall does not need
     */
    public function put(mixed $rows, ?int $base, int $now): bool
    {
        $rows = self::checked($rows);
        if (null !== $base && $base !== $this->revision) {
            return false;
        }
        if (null === $base || $now - $this->keptAt >= self::OLDER_EVERY_S) {
            $this->keep($now);
        }
        $this->show($rows, null === $base, null, $now);

        return true;
    }

    /**
     * Puts up the wall before this one. After the oldest comes the newest again, so nobody can lose one by going back.
     *
     * @return bool false when there is none
     */
    public function back(int $now): bool
    {
        $before = $this->shown;
        if (null === $before) {
            $before = count($this->older);
            if ($this->keep($now)) {
                $before = count($this->older) - 1;
            }
        }
        if ([] === $this->older) {
            return false;
        }
        $index = 0 === $before ? count($this->older) - 1 : $before - 1;
        $this->show(json_decode((string) gzinflate($this->older[$index]), true, 8, JSON_THROW_ON_ERROR), true, $index, $now);

        return true;
    }

    /** @return bool whether the time of the wall is up and an empty one is there now */
    public function startAfresh(int $now): bool
    {
        if (null === $this->endsAt || $now < $this->endsAt) {
            return false;
        }
        $this->keep($now);
        $this->show([], true, null, $now);

        return true;
    }

    /** @param list<Row> $rows */
    private function show(array $rows, bool $isAnother, ?int $older, int $now): void
    {
        ++$this->revision;
        if ($isAnother) {
            ++$this->round;
            $this->endsAt = null;
        }
        $this->rows = $rows;
        $this->shown = $older;
        if ([] !== $rows && !$this->isPrivate) {
            $this->endsAt ??= $now + self::LASTS_S;
        }
    }

    /** @return bool whether the wall was added to the older ones, which hold no empty one and none twice */
    private function keep(int $now): bool
    {
        if ([] === $this->rows || null !== $this->shown) {
            return false;
        }
        $this->keptAt = $now;
        $packed = (string) gzdeflate(json_encode($this->rows, JSON_THROW_ON_ERROR | JSON_PRESERVE_ZERO_FRACTION));
        $this->older = array_slice([...$this->older, $packed], -self::OLDER);

        return true;
    }

    /** @return list<Row> */
    private static function checked(mixed $rows): array
    {
        if (!is_array($rows) || !array_is_list($rows)) {
            throw new \InvalidArgumentException('This wall cannot go into the lobby');
        }
        if (count($rows) > self::ITEMS) {
            throw new \InvalidArgumentException(sprintf('The lobby takes up to %d items', self::ITEMS));
        }
        foreach ($rows as $row) {
            if (!is_array($row) || !isset($row['id'], $row['device'], $row['at'])) {
                throw new \InvalidArgumentException('This wall cannot go into the lobby');
            }
            foreach ($row as $key => $value) {
                $isKnown = match ($key) {
                    'id' => self::isNumber($value),
                    'on' => 'floor' === $value || self::isNumber($value),
                    'device' => self::isName($value),
                    'at' => is_array($value) && [0, 1] === array_keys($value) && self::isMeasure($value[0]) && self::isMeasure($value[1]),
                    'fly' => is_array($value) && ['height_m', 'id'] === array_keys($value) && self::isMeasure($value['height_m']) && self::isName($value['id']),
                    'yaw_deg', 'pitch_deg', 'roll_deg', 'extend_to_m' => self::isMeasure($value),
                    'packed' => true === $value,
                    default => false,
                };
                if (!$isKnown) {
                    throw new \InvalidArgumentException('This wall cannot go into the lobby');
                }
            }
        }
        if (count(array_unique(array_column($rows, 'id'))) < count($rows)) {
            throw new \InvalidArgumentException('This wall cannot go into the lobby');
        }

        return $rows;
    }

    /** The number of an item as the page gives it. */
    private static function isNumber(mixed $value): bool
    {
        return is_string($value) && 1 === preg_match('/^p\d{1,7}$/D', $value);
    }

    /** The name of a device or of what an item hangs on. */
    private static function isName(mixed $value): bool
    {
        return is_string($value) && 1 === preg_match('/^[a-z0-9][a-z0-9_-]{0,63}$/D', $value);
    }

    private static function isMeasure(mixed $value): bool
    {
        return (is_int($value) || is_float($value)) && abs($value) <= self::LARGEST_NUMBER;
    }
}
