<?php

declare(strict_types=1);

namespace App\Spec;

/**
 * The wood that stands ahead of a baffle set back into the cabinet: a lid and a floor with a curved front edge.
 *
 * The Tecnare is the case. Its flat horn insert carries every mouth and ends flush with two straight side walls. Lid
 * and floor reach past both, and their front edge is an arc that stands furthest forward in its middle.
 *
 * **The declared width is the one across the two corners** of that arc, which stand `bow_m` behind its middle, so the
 * taper runs over `depth − bow`. {@see outline} is that plan view, and both the drawing and the contact solve take it
 * from here ({@see DeviceSpec::contactCorners}), so two cabinets touch where their drawn walls do.
 */
final class FrontFrame
{
    public const KEYS = ['lid_m', 'bow_m'];

    /** How far the recess's cutter starts ahead of the front, so that none of its faces lies in the front's plane. */
    public const OVERLAP_M = 0.01;

    /** How many straight pieces draw the arc. At 16 a Tecnare's edge stays within 0.11 mm of the true one. */
    public const DRAWN_PIECES = 16;

    /**
     * How many pieces the contact solve reads, which are the two corners and the middle. No neighbour reaches the
     * arc between them, because it only bulges forward.
     */
    public const CONTACT_PIECES = 2;

    /**
     * @param float $lidM thickness of the lid and of the floor
     * @param float $bowM how far the edge of lid and floor falls back from its middle to its corners
     */
    public function __construct(
        public readonly float $lidM,
        public readonly float $bowM,
    ) {
    }

    public static function fromReader(?ArrayReader $reader): ?self
    {
        if (null === $reader) {
            return null;
        }

        $unknown = $reader->unknownKeys(self::KEYS);
        if ([] !== $unknown) {
            throw new InvalidSpecException(sprintf("geometry.front_frame: unknown key '%s' (allowed: %s)", $unknown[0], implode(', ', self::KEYS)));
        }

        return new self($reader->requireFloat('lid_m'), $reader->requireFloat('bow_m'));
    }

    /**
     * The cabinet seen from above, counter-clockwise from the left corner of its front.
     *
     * An even number of `$pieces` puts a point on the middle of the arc, which is what keeps the cabinet as deep as
     * its spec declares.
     *
     * @return list<array{float, float}>
     */
    public function outline(Dimensions $dimensions, ?float $backWidth, int $pieces = self::DRAWN_PIECES): array
    {
        $front = -$dimensions->depth / 2;
        $back = $dimensions->depth / 2;
        $halfFront = $dimensions->width / 2;
        $halfBack = ($backWidth ?? $dimensions->width) / 2;
        // The circle through both corners and the middle of the edge. A spec is taken at face value until the validator
        // has spoken, so a bow of 0 is a straight edge here and no division by zero.
        $radius = ($halfFront ** 2 + $this->bowM ** 2) / (2 * max($this->bowM, 1e-9));

        $points = [];
        for ($index = 0; $index <= $pieces; ++$index) {
            $x = $halfFront * (2 * $index / $pieces - 1);
            $points[] = [$x, $front + $radius - sqrt($radius ** 2 - $x ** 2)];
        }

        return [...$points, [$halfBack, $back], [-$halfBack, $back]];
    }

    /**
     * The width and height the baffle shows between lid, floor and the outer faces of the side walls.
     *
     * @return array{float, float}
     */
    public function openingM(Dimensions $dimensions, ?float $backWidth, float $insetM): array
    {
        $narrowing = $dimensions->width - ($backWidth ?? $dimensions->width);
        // The validator refuses a bow as deep as the cabinet, and it still has to get here to say so.
        $run = max($dimensions->depth - $this->bowM, 1e-9);

        return [
            $dimensions->width - $narrowing * ($insetM - $this->bowM) / $run,
            $dimensions->height - 2 * $this->lidM,
        ];
    }

    /**
     * What the bpy side builds, with every corner worked out so that it derives nothing.
     *
     * `recess_m` is the box cut out in front of the baffle, as its lowest and its highest corner. It runs across the
     * whole width, because the side walls end where the baffle stands.
     *
     * @return array{outline_m: list<array{float, float}>, recess_m: array{array{float, float, float}, array{float, float, float}}}
     */
    public function planArray(Dimensions $dimensions, ?float $backWidth, float $insetM): array
    {
        $front = -$dimensions->depth / 2;
        $side = $dimensions->width / 2 + self::OVERLAP_M;

        return [
            'outline_m' => $this->outline($dimensions, $backWidth),
            'recess_m' => [
                [-$side, $front - self::OVERLAP_M, $this->lidM],
                [$side, $front + $insetM, $dimensions->height - $this->lidM],
            ],
        ];
    }

    /**
     * @return array{lid_m: float, bow_m: float}
     */
    public function toArray(): array
    {
        return ['lid_m' => $this->lidM, 'bow_m' => $this->bowM];
    }
}
