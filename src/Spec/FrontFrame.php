<?php

declare(strict_types=1);

namespace App\Spec;

/**
 * The wood that stands ahead of a baffle set back into the cabinet: a lid and a floor with a front edge that bows
 * forward, and two side walls that end between that edge and the baffle.
 *
 * The Tecnare and our self-built top are the two cases. Both carry every mouth in a flat horn insert. The Tecnare's lid
 * and floor end in an arc, and its side walls in one straight edge from the floor to the lid, `wall_inset_m` behind the
 * middle of that arc. On the self-built one the edge is three straight pieces, `flat_m` being the middle one, and the
 * side walls are flush with its corners near the lid and the floor and step back to the baffle at 45° between them.
 *
 * **The declared width is the one across the two corners** of that edge, which stand `bow_m` behind its middle, so the
 * taper runs over `depth − bow`. {@see outline} is that plan view, and both the drawing and the contact solve take it
 * from here ({@see DeviceSpec::contactCorners}), so two cabinets touch where their drawn walls do.
 */
final class FrontFrame
{
    public const KEYS = ['lid_m', 'bow_m', 'flat_m', 'wall_m', 'wall_inset_m', 'cheek_m'];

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
     * @param float $wallM thickness of each side wall, square to the wall
     * @param float|null $flatM length of the straight middle piece of that edge, or null when the edge is an arc
     * @param float|null $wallInsetM how far the walls' straight front edges stand behind the middle of that edge, or
     *                               null for walls that step back
     * @param float|null $cheekM how far from the top and the bottom walls that step back stay flush with the corners,
     *                           or null for straight ones
     */
    public function __construct(
        public readonly float $lidM,
        public readonly float $bowM,
        public readonly float $wallM,
        public readonly ?float $flatM = null,
        public readonly ?float $wallInsetM = null,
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
            $reader->requireFloat('wall_m'),
            $reader->optionalFloat('flat_m'),
            $reader->optionalFloat('wall_inset_m'),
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
     * `recess_m` is the space in front of the baffle as two rings of corners, each of which faces its partner in the
     * other ring. Every face between them is flat, because the walls run straight along the taper and the step at 45°.
     *
     * @return array{outline_m: list<array{float, float}>, recess_m: list<list<array{float, float, float}>>}
     */
    public function planArray(Dimensions $dimensions, ?float $backWidth, float $insetM): array
    {
        return [
            'outline_m' => $this->outline($dimensions, $backWidth),
            'recess_m' => null === $this->cheekM
                ? $this->recessBetweenStraightWalls($dimensions, $backWidth, $insetM)
                : array_map(
                    fn (float $behindFront): array => $this->steppedRing($dimensions, $backWidth, $this->cheekM, $behindFront),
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
            'wall_inset_m' => $this->wallInsetM,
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
            - $this->wallM * hypot(1.0, $taper);
    }

    /**
     * The recess between side walls with a straight front edge: one outline seen from above, on the floor and under the
     * lid.
     *
     * It crosses the whole cabinet ahead of those edges and fills the clear width between the walls behind them.
     *
     * @return list<list<array{float, float, float}>>
     */
    private function recessBetweenStraightWalls(Dimensions $dimensions, ?float $backWidth, float $insetM): array
    {
        $outer = $dimensions->width / 2 + self::OVERLAP_M;
        // Without a stated edge the walls end with the corners. The validator refuses that spec, as it does a bow of 0.
        $edge = $this->wallInsetM ?? $this->bowM;

        $right = [
            [$outer, -self::OVERLAP_M],
            [$outer, $edge],
            [$this->halfOpeningM($dimensions, $backWidth, $edge), $edge],
            [$this->halfOpeningM($dimensions, $backWidth, $insetM), $insetM],
        ];
        $left = array_map(static fn (array $corner): array => [-$corner[0], $corner[1]], array_reverse($right));
        $front = -$dimensions->depth / 2;

        return array_map(
            static fn (float $z): array => array_map(
                static fn (array $corner): array => [$corner[0], $front + $corner[1], $z],
                [...$right, ...$left],
            ),
            [$this->lidM, $dimensions->height - $this->lidM],
        );
    }

    /**
     * The cross-section of the recess at one depth, between side walls that step back.
     *
     * It leaves the clear width between the walls near lid and floor, and the whole width where they step back.
     *
     * @return list<array{float, float, float}>
     */
    private function steppedRing(Dimensions $dimensions, ?float $backWidth, float $cheekM, float $behindFront): array
    {
        $outer = $dimensions->width / 2 + self::OVERLAP_M;
        $inner = $this->halfOpeningM($dimensions, $backWidth, $behindFront);
        $low = $this->lidM;
        $lowStep = $cheekM + $behindFront - $this->bowM;
        $high = $dimensions->height - $low;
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

        $y = -$dimensions->depth / 2 + $behindFront;

        return array_map(static fn (array $corner): array => [$corner[0], $y, $corner[1]], $corners);
    }
}
