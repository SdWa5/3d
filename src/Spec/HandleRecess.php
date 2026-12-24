<?php

declare(strict_types=1);

namespace App\Spec;

/**
 * One kind of handle recess whose shape and places are known, cut into every face it names.
 *
 * `physical.handles` takes it beside plain names, which draw a default slot. Its outline has four round tips. The sides
 * between them run straight or curve inwards by `dent_m`, so the same numbers describe a Tecnare's upright oval, whose
 * tips have half its width as their radius, and the concave square of our self-built top.
 *
 * **It is cut square into the wall as the wall stands.** A tapered cabinet's sides lie inside its declared box, so a
 * cutter on the box's side would miss them.
 */
final class HandleRecess
{
    public const KEYS = ['faces', 'at_m', 'size_m', 'radius_m', 'dent_m', 'depth_m'];

    public const FACES = ['left', 'right', 'back', 'top'];

    /** How far the cutter starts outside the wall, so that none of its faces lies in the wall's own plane. */
    public const OVERLAP_M = 0.01;

    /** How many straight pieces draw each arc. On both Tecnare tops the outline stays within 0.2 mm of the true one. */
    private const PIECES = 8;

    /**
     * @param list<string> $faces
     * @param list<array{float, float}> $atM the middle of each recess on its face, in the measuring frame: `[y, z]` on
     *                                       a side, `[x, z]` on the back and `[x, y]` on the lid
     * @param array{float, float} $sizeM over the tips, along the same two directions
     * @param float $radiusM radius of the four tips
     * @param float $dentM how far the middle of each side lies inside the line over its two tips
     */
    public function __construct(
        public readonly array $faces,
        public readonly array $atM,
        public readonly array $sizeM,
        public readonly float $radiusM,
        public readonly float $dentM,
        public readonly float $depthM,
    ) {
    }

    public static function fromReader(ArrayReader $reader): self
    {
        $unknown = $reader->unknownKeys(self::KEYS);
        if ([] !== $unknown) {
            throw new InvalidSpecException(sprintf("physical.handles: unknown key '%s' (allowed: %s)", $unknown[0], implode(', ', self::KEYS)));
        }

        $size = $reader->numberList('size_m');
        if (2 !== count($size)) {
            throw new InvalidSpecException('physical.handles: size_m needs two numbers, along the face and across it');
        }

        return new self(
            $reader->stringList('faces'),
            $reader->pointList('at_m'),
            [$size[0], $size[1]],
            $reader->requireFloat('radius_m'),
            $reader->optionalFloat('dent_m', 0.0) ?? 0.0,
            $reader->requireFloat('depth_m'),
        );
    }

    /**
     * Whether an arc from tip to tip can curve in as far as `dent_m` says.
     *
     * Two tips that overlap meet in a point no arc between them reaches past. And a side that turns by more than 45° on
     * its way to a tip, which it does from √2 − 1 of the way there, would pinch that tip off.
     */
    public function dentFits(): bool
    {
        if (0.0 === $this->dentM) {
            return true;
        }

        $reach = min($this->sizeM) / 2 - $this->radiusM;

        return $this->dentM > 0.0
            && $this->dentM <= (M_SQRT2 - 1) * $reach
            && $this->bendRadiusM($reach) > $this->radiusM;
    }

    /**
     * What the bpy side cuts out, as two rings of corners for each recess: one outside the wall and one on the floor of
     * the recess.
     *
     * @return list<array{list<array{float, float, float}>, list<array{float, float, float}>}>
     */
    public function cutters(DeviceSpec $spec): array
    {
        $outline = $this->outline();
        $cutters = [];
        foreach ($this->faces as $face) {
            foreach ($this->atM as $at) {
                [$middle, $along, $across, $out] = self::plane($spec, $face, $at);
                $ring = static fn (float $off): array => array_map(static fn (array $corner): array => [
                    $middle[0] + $corner[0] * $along[0] + $corner[1] * $across[0] + $off * $out[0],
                    $middle[1] + $corner[0] * $along[1] + $corner[1] * $across[1] + $off * $out[1],
                    $middle[2] + $corner[0] * $along[2] + $corner[1] * $across[2] + $off * $out[2],
                ], $outline);
                $cutters[] = [$ring(self::OVERLAP_M), $ring(-$this->depthM)];
            }
        }

        return $cutters;
    }

    /**
     * Where a recess sits: its middle on the face, the face's two directions and the way out of the cabinet.
     *
     * @param array{float, float} $at
     *
     * @return list<array{float, float, float}>
     */
    private static function plane(DeviceSpec $spec, string $face, array $at): array
    {
        if ('top' === $face) {
            return [[$at[0], $at[1], $spec->dimensions->height], [1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];
        }
        if ('back' === $face) {
            return [[$at[0], $spec->dimensions->depth / 2, $at[1]], [1.0, 0.0, 0.0], [0.0, 0.0, 1.0], [0.0, 1.0, 0.0]];
        }

        $side = 'left' === $face ? -1.0 : 1.0;
        $taper = $spec->taper();
        $slant = hypot(1.0, $taper);

        return [
            [$side * $spec->halfWidthAt($at[0]), $at[0], $at[1]],
            [-$side * $taper / $slant, 1.0 / $slant, 0.0],
            [0.0, 0.0, 1.0],
            [$side / $slant, $taper / $slant, 0.0],
        ];
    }

    /**
     * The outline around its own middle, counter-clockwise.
     *
     * One quarter is worked out and mirrored. Each curved side runs around the same centre as an arc through the middles
     * of its two tips, one tip radius closer to that centre, so it meets both tips without a corner.
     *
     * @return list<array{float, float}>
     */
    private function outline(): array
    {
        $along = $this->sizeM[0] / 2 - $this->radiusM;
        $across = $this->sizeM[1] / 2 - $this->radiusM;

        if ($this->dentM > 0.0) {
            $besideM = $this->bendRadiusM($across);
            $aboveM = $this->bendRadiusM($along);
            $besideTurn = asin($across / $besideM);
            $aboveTurn = asin($along / $aboveM);
            $quarter = [
                ...self::arc($along - $this->dentM + $besideM, 0.0, $besideM - $this->radiusM, M_PI, M_PI - $besideTurn),
                ...self::arc($along, $across, $this->radiusM, -$besideTurn, M_PI_2 + $aboveTurn),
                ...self::arc(0.0, $across - $this->dentM + $aboveM, $aboveM - $this->radiusM, $aboveTurn - M_PI_2, -M_PI_2),
            ];
        } else {
            $quarter = self::arc($along, $across, $this->radiusM, 0.0, M_PI_2);
        }

        $half = [
            ...$quarter,
            ...array_map(static fn (array $point): array => [-$point[0], $point[1]], array_reverse($quarter)),
        ];
        $points = [
            ...$half,
            ...array_map(static fn (array $point): array => [-$point[0], -$point[1]], $half),
        ];

        // Two arcs that meet both bring the point they meet in.
        $outline = [];
        $previous = $points[count($points) - 1];
        foreach ($points as $point) {
            if (hypot($point[0] - $previous[0], $point[1] - $previous[1]) > 1e-9) {
                $outline[] = $point;
            }
            $previous = $point;
        }

        return $outline;
    }

    /** Radius of the arc through the middles of two tips that stand `$reach` metres either side of its lowest point. */
    private function bendRadiusM(float $reach): float
    {
        return ($reach ** 2 + $this->dentM ** 2) / (2 * $this->dentM);
    }

    /**
     * @return list<array{float, float}>
     */
    private static function arc(float $x, float $y, float $radius, float $from, float $to): array
    {
        $points = [];
        for ($index = 0; $index <= self::PIECES; ++$index) {
            $angle = $from + ($to - $from) * $index / self::PIECES;
            $points[] = [$x + $radius * cos($angle), $y + $radius * sin($angle)];
        }

        return $points;
    }
}
