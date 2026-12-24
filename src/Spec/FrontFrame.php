<?php

declare(strict_types=1);

namespace App\Spec;

/**
 * The wood that stands ahead of a baffle set back into the cabinet: a lid and a floor, and side walls that may reach
 * past the baffle with them.
 *
 * The Tecnare and our self-built top are the two cases. Both carry every mouth in a flat horn insert. On the Tecnare
 * that insert ends flush with two straight side walls, and lid and floor reach past both with a front edge that is an
 * arc. On the self-built one the edge is three straight pieces, `flat_m` being the middle one, and the side walls are
 * flush with its corners near the lid and the floor and step back to the baffle at 45° between them.
 *
 * **The declared width is the one across the two corners** of that edge, which stand `bow_m` behind its middle, so the
 * taper runs over `depth − bow`. {@see outline} is that plan view, and both the drawing and the contact solve take it
 * from here ({@see DeviceSpec::contactCorners}), so two cabinets touch where their drawn walls do.
 */
final class FrontFrame
{
    public const KEYS = ['lid_m', 'bow_m', 'flat_m', 'wall_m', 'cheek_m'];

    /** How far the recess's cutter starts ahead of the front, so that none of its faces lies in the front's plane. */
    public const OVERLAP_M = 0.01;

    /** How many straight pieces draw the arc. At 16 a Tecnare's edge stays within 0.11 mm of the true one. */
    public const DRAWN_PIECES = 16;

    /**
     * How many pieces of an arc the contact solve reads, which are the two corners and the middle. No neighbour reaches
     * the arc between them, because it only bulges forward.
     */
    public const CONTACT_PIECES = 2;

    /**
     * @param float $lidM thickness of the lid and of the floor
     * @param float $bowM how far the edge of lid and floor falls back from its middle to its corners
     * @param float|null $flatM length of the straight middle piece of that edge, or null when the edge is an arc
     * @param float|null $wallM thickness of each side wall, square to the wall, or null when they end at the baffle
     * @param float|null $cheekM how far from the top and the bottom those walls stay flush with the corners; stated
     *                           together with `$wallM` or not at all
     */
    public function __construct(
        public readonly float $lidM,
        public readonly float $bowM,
        public readonly ?float $flatM = null,
        public readonly ?float $wallM = null,
        public readonly ?float $cheekM = null,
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

        return new self(
            $reader->requireFloat('lid_m'),
            $reader->requireFloat('bow_m'),
            $reader->optionalFloat('flat_m'),
            $reader->optionalFloat('wall_m'),
            $reader->optionalFloat('cheek_m'),
        );
    }

    /**
     * The cabinet seen from above, counter-clockwise from the left corner of its front.
     *
     * An even number of `$pieces` puts a point on the middle of the arc, which is what keeps the cabinet as deep as
     * its spec declares. A front of three straight pieces has its corners stated and ignores the number.
     *
     * @return list<array{float, float}>
     */
    public function outline(Dimensions $dimensions, ?float $backWidth, int $pieces = self::DRAWN_PIECES): array
    {
        $back = $dimensions->depth / 2;
        $halfBack = ($backWidth ?? $dimensions->width) / 2;

        return [...$this->edge($dimensions, $pieces), [$halfBack, $back], [-$halfBack, $back]];
    }

    /**
     * The width and height the baffle shows between lid, floor and side walls, which every opening has to fit into.
     *
     * Walls that end at the baffle leave it their full width, up to their outer faces.
     *
     * @return array{float, float}
     */
    public function openingM(Dimensions $dimensions, ?float $backWidth, float $insetM): array
    {
        return [
            2 * $this->halfOpeningM($dimensions, $backWidth, $insetM),
            $dimensions->height - 2 * $this->lidM,
        ];
    }

    /**
     * What the bpy side builds, with every corner worked out so that it derives nothing.
     *
     * `recess_m` is the space in front of the baffle as two rings of corners, the first ahead of the front and the
     * second on the baffle. Every face between them is flat, because the walls run straight along the taper and the
     * step at 45°.
     *
     * @return array{outline_m: list<array{float, float}>, recess_m: list<list<array{float, float, float}>>}
     */
    public function planArray(Dimensions $dimensions, ?float $backWidth, float $insetM): array
    {
        return [
            'outline_m' => $this->outline($dimensions, $backWidth),
            'recess_m' => array_map(
                fn (float $behindFront): array => $this->recessRing($dimensions, $backWidth, $behindFront),
                [-self::OVERLAP_M, $insetM],
            ),
        ];
    }

    /**
     * Only what the spec states, so the validator checks no value nobody wrote.
     *
     * @return array<string, float>
     */
    public function toArray(): array
    {
        return array_filter([
            'lid_m' => $this->lidM,
            'bow_m' => $this->bowM,
            'flat_m' => $this->flatM,
            'wall_m' => $this->wallM,
            'cheek_m' => $this->cheekM,
        ], static fn (?float $value): bool => null !== $value);
    }

    /**
     * The front edge of lid and floor, from its left corner to its right one.
     *
     * @return list<array{float, float}>
     */
    private function edge(Dimensions $dimensions, int $pieces): array
    {
        $front = -$dimensions->depth / 2;
        $halfFront = $dimensions->width / 2;
        if (null !== $this->flatM) {
            $corner = $front + $this->bowM;
            $halfFlat = $this->flatM / 2;

            return [[-$halfFront, $corner], [-$halfFlat, $front], [$halfFlat, $front], [$halfFront, $corner]];
        }

        // The circle through both corners and the middle of the edge. A spec is taken at face value until the validator
        // has spoken, so a bow of 0 is a straight edge here and no division by zero.
        $radius = ($halfFront ** 2 + $this->bowM ** 2) / (2 * max($this->bowM, 1e-9));

        $points = [];
        for ($index = 0; $index <= $pieces; ++$index) {
            $x = $halfFront * (2 * $index / $pieces - 1);
            $points[] = [$x, $front + $radius - sqrt($radius ** 2 - $x ** 2)];
        }

        return $points;
    }

    /** Half the clear width between the side walls, `$behindFront` metres behind the front. */
    private function halfOpeningM(Dimensions $dimensions, ?float $backWidth, float $behindFront): float
    {
        // The validator refuses a bow as deep as the cabinet, and it still has to get here to say so.
        $run = max($dimensions->depth - $this->bowM, 1e-9);
        $taper = ($dimensions->width - ($backWidth ?? $dimensions->width)) / 2 / $run;

        return $dimensions->width / 2
            - ($behindFront - $this->bowM) * $taper
            - ($this->wallM ?? 0.0) * hypot(1.0, $taper);
    }

    /**
     * The cross-section of the recess at one depth.
     *
     * Between walls that end at the baffle it is a rectangle across the whole cabinet. Walls that reach past it leave
     * the clear width between them near lid and floor, and the whole width where they step back.
     *
     * @return list<array{float, float, float}>
     */
    private function recessRing(Dimensions $dimensions, ?float $backWidth, float $behindFront): array
    {
        $outer = $dimensions->width / 2 + self::OVERLAP_M;
        $low = $this->lidM;
        $high = $dimensions->height - $this->lidM;

        if (null === $this->wallM || null === $this->cheekM) {
            $corners = [[-$outer, $low], [$outer, $low], [$outer, $high], [-$outer, $high]];
        } else {
            $inner = $this->halfOpeningM($dimensions, $backWidth, $behindFront);
            $lowStep = $this->cheekM + $behindFront - $this->bowM;
            $highStep = $dimensions->height - $lowStep;
            $corners = [
                [-$inner, $low],
                [$inner, $low],
                [$inner, $lowStep],
                [$outer, $lowStep],
                [$outer, $highStep],
                [$inner, $highStep],
                [$inner, $high],
                [-$inner, $high],
                [-$inner, $highStep],
                [-$outer, $highStep],
                [-$outer, $lowStep],
                [-$inner, $lowStep],
            ];
        }

        $y = -$dimensions->depth / 2 + $behindFront;

        return array_map(static fn (array $corner): array => [$corner[0], $y, $corner[1]], $corners);
    }
}
