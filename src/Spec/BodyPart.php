<?php

declare(strict_types=1);

namespace App\Spec;

/**
 * One solid of a device whose spec lists them, for {@see Shape::Parts}: a lamp's housing, its bracket, a knob.
 *
 * A box stands about `at_m`, its middle. A tube runs from `at_m` to `to_m`, the middles of its two ends. Both are
 * metres from the middle of the device's floor, x to the right, y to the back and z up, as a rigging point is.
 *
 * **It is for a device that none of the other shapes is like, and it knows nothing about lamps.** A strobe is a box
 * in a bracket and a scanner a longer box with a mirror in front of it. A shape of its own for each would be a class,
 * a check and a builder every time, where a list is twenty lines of its spec.
 */
final class BodyPart
{
    public const KEYS = ['id', 'at_m', 'size_m', 'to_m', 'diameter_m', 'color', 'glow'];

    /** The brightest a part may shine. From about here on a picture shows a white patch instead of a field. */
    public const MAX_GLOW = 50.0;

    /**
     * @param array{float, float, float} $at
     * @param array{float, float, float}|null $size a box's width, depth and height, null for a tube
     * @param array{float, float, float}|null $to a tube's other end, null for a box
     * @param string|null $color null for the device's own `appearance.color`
     */
    public function __construct(
        public readonly string $id,
        public readonly array $at,
        public readonly ?array $size,
        public readonly ?array $to,
        public readonly ?float $diameter,
        public readonly ?string $color,
        public readonly float $glow,
    ) {
    }

    public static function fromReader(ArrayReader $reader): self
    {
        $id = $reader->requireString('id');
        $unknown = $reader->unknownKeys(self::KEYS);
        if ([] !== $unknown) {
            $allowed = implode(', ', self::KEYS);
            throw new InvalidSpecException("geometry.parts.{$id}: unknown key '{$unknown[0]}' (allowed: {$allowed})");
        }

        $isTube = $reader->has('to_m');
        if ($reader->has('size_m') === $isTube || $reader->has('diameter_m') !== $isTube) {
            $either = 'size_m for a box, or to_m and diameter_m for a tube';
            throw new InvalidSpecException("geometry.parts.{$id}: state {$either}");
        }

        return new self(
            $id,
            $reader->requireVector3('at_m'),
            $isTube ? null : $reader->requireVector3('size_m'),
            $isTube ? $reader->requireVector3('to_m') : null,
            $isTube ? $reader->requireFloat('diameter_m') : null,
            $reader->optionalString('color'),
            $reader->optionalFloat('glow', 0.0) ?? 0.0,
        );
    }

    /** The shortest side of a box, or the smaller of a tube's length and diameter. */
    public function smallestSize(): float
    {
        return min($this->size ?? [$this->diameter, $this->length()]);
    }

    /**
     * The lowest and the highest corner of the box round this part.
     *
     * @return array{list<float>, list<float>}
     */
    public function extent(): array
    {
        $end = $this->to ?? $this->at;
        $length = $this->length();
        // A box reaches half its size to either side. The round end of a tube reaches its whole radius straight across
        // the tube and nothing along it.
        $across = fn (float $along): float => $this->diameter / 2 * sqrt(max(0.0, 1 - ($along / $length) ** 2));
        $reach = null !== $this->size
            ? array_map(static fn (float $size): float => $size / 2, $this->size)
            : array_map($across, $this->steps());

        return [
            array_map(static fn (float $a, float $b, float $r): float => min($a, $b) - $r, $this->at, $end, $reach),
            array_map(static fn (float $a, float $b, float $r): float => max($a, $b) + $r, $this->at, $end, $reach),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(): array
    {
        return [
            'id' => $this->id,
            'at_m' => $this->at,
            'size_m' => $this->size,
            'to_m' => $this->to,
            'diameter_m' => $this->diameter,
            'color' => $this->color,
            'glow' => $this->glow,
        ];
    }

    /** From one end of a tube to the other, 0 for a box. */
    private function length(): float
    {
        return sqrt(array_sum(array_map(static fn (float $step): float => $step ** 2, $this->steps())));
    }

    /**
     * How far a tube goes along each axis.
     *
     * @return list<float>
     */
    private function steps(): array
    {
        return array_map(static fn (float $from, float $to): float => $to - $from, $this->at, $this->to ?? $this->at);
    }
}
