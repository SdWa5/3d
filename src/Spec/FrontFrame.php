<?php

declare(strict_types=1);

namespace App\Spec;

/**
 * The wood that stands ahead of a baffle set back into the cabinet: lid, floor and two side walls.
 *
 * The Tecnare is the case. Its flat horn insert carries every mouth and sits inside a wooden box that reaches past
 * it. Lid and floor bow forward, with a straight middle piece and two straight ends falling back to the corners. The
 * side walls are flush with those corners near the top and the bottom, and step back to the baffle at 45° between
 * them.
 *
 * **The declared width is the one across the two corners**, which stand `bow_m` behind the middle of the edge, so the
 * taper runs over `depth − bow`. {@see outline} is that plan view, and both the drawing and the contact solve take it
 * from here ({@see DeviceSpec::contactCorners}), so two cabinets touch where their drawn walls do.
 */
final class FrontFrame
{
    public const KEYS = ['lid_m', 'wall_m', 'bow_m', 'flat_m', 'cheek_m'];

    /** How far the recess's cutter starts ahead of the front, so that none of its faces lies in the front's plane. */
    public const OVERLAP_M = 0.01;

    /**
     * @param float $lidM thickness of the lid and of the floor
     * @param float $wallM thickness of each side wall, square to the wall
     * @param float $bowM how far the edge of lid and floor falls back from its middle to its corners
     * @param float $flatM length of the straight middle piece of that edge
     * @param float $cheekM how far from the top and the bottom the side walls stay flush with the corners
     */
    public function __construct(
        public readonly float $lidM,
        public readonly float $wallM,
        public readonly float $bowM,
        public readonly float $flatM,
        public readonly float $cheekM,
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
            $reader->requireFloat('wall_m'),
            $reader->requireFloat('bow_m'),
            $reader->requireFloat('flat_m'),
            $reader->requireFloat('cheek_m'),
        );
    }

    /**
     * The cabinet seen from above, counter-clockwise from the left end of the straight middle piece.
     *
     * @return list<array{float, float}>
     */
    public function outline(Dimensions $dimensions, ?float $backWidth): array
    {
        $front = -$dimensions->depth / 2;
        $back = $dimensions->depth / 2;
        $corner = $front + $this->bowM;
        $halfFlat = $this->flatM / 2;
        $halfFront = $dimensions->width / 2;
        $halfBack = ($backWidth ?? $dimensions->width) / 2;

        return [
            [-$halfFlat, $front],
            [$halfFlat, $front],
            [$halfFront, $corner],
            [$halfBack, $back],
            [-$halfBack, $back],
            [-$halfFront, $corner],
        ];
    }

    /**
     * The clear width and height in front of the baffle, which every opening has to fit into.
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
     * `recess_m` is the space in front of the baffle as two rings of twelve corners, the first ahead of the front and
     * the second on the baffle. Every face between them is flat, because the walls run straight along the taper and
     * the step at 45°.
     *
     * @return array{outline_m: list<array{float, float}>, recess_m: list<list<array{float, float, float}>>}
     */
    public function planArray(Dimensions $dimensions, ?float $backWidth, float $insetM): array
    {
        $rings = [];
        foreach ([-self::OVERLAP_M, $insetM] as $behindFront) {
            $rings[] = $this->recessRing(
                $dimensions,
                $behindFront,
                $this->halfOpeningM($dimensions, $backWidth, $behindFront),
            );
        }

        return ['outline_m' => $this->outline($dimensions, $backWidth), 'recess_m' => $rings];
    }

    /**
     * @return array{lid_m: float, wall_m: float, bow_m: float, flat_m: float, cheek_m: float}
     */
    public function toArray(): array
    {
        return [
            'lid_m' => $this->lidM,
            'wall_m' => $this->wallM,
            'bow_m' => $this->bowM,
            'flat_m' => $this->flatM,
            'cheek_m' => $this->cheekM,
        ];
    }

    /** Half the clear width between the side walls, `$behindFront` metres behind the front. */
    private function halfOpeningM(Dimensions $dimensions, ?float $backWidth, float $behindFront): float
    {
        // A bow as deep as the cabinet is refused by the validator, which still has to get here to say so.
        $run = max($dimensions->depth - $this->bowM, 1e-9);
        $taper = ($dimensions->width - ($backWidth ?? $dimensions->width)) / 2 / $run;

        return $dimensions->width / 2 - ($behindFront - $this->bowM) * $taper - $this->wallM * hypot(1.0, $taper);
    }

    /**
     * The cross-section of the recess at one depth: the opening, and the wide part where the side walls step back.
     *
     * @return list<array{float, float, float}>
     */
    private function recessRing(Dimensions $dimensions, float $behindFront, float $inner): array
    {
        $y = -$dimensions->depth / 2 + $behindFront;
        $outer = $dimensions->width / 2 + self::OVERLAP_M;
        $height = $dimensions->height;
        $lid = $this->lidM;
        $step = $this->cheekM + $behindFront - $this->bowM;

        return [
            [-$inner, $y, $lid],
            [$inner, $y, $lid],
            [$inner, $y, $step],
            [$outer, $y, $step],
            [$outer, $y, $height - $step],
            [$inner, $y, $height - $step],
            [$inner, $y, $height - $lid],
            [-$inner, $y, $height - $lid],
            [-$inner, $y, $height - $step],
            [-$outer, $y, $height - $step],
            [-$outer, $y, $step],
            [-$inner, $y, $step],
        ];
    }
}
