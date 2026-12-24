<?php

declare(strict_types=1);

namespace App\Tests\Spec;

use App\Build\BuildPlan;
use App\Spec\DeviceSpec;
use App\Spec\InvalidSpecException;
use App\Tests\Support\SpecFactory;
use PHPUnit\Framework\TestCase;

/**
 * The `geometry.front_frame` block: the wood that stands ahead of a baffle set back into the cabinet.
 *
 * The fixtures are our two kinds of top, both 0.5 m across the corners, 0.345 m at the back and 0.52 m deep, and the
 * expected figures are worked out from them by hand. The Tecnare's edge is an arc that falls back 26 mm, its side walls
 * end 36 mm behind the middle of that arc and its baffle sits 45 mm behind it. The self-built one's edge is three
 * straight pieces that fall back 28 mm, with side walls that step back to a baffle 57 mm behind.
 */
final class FrontFrameTest extends TestCase
{
    private const ARC = ['lid_m' => 0.018, 'bow_m' => 0.026, 'wall_m' => 0.015, 'wall_inset_m' => 0.036];

    private const STEPPED = ['lid_m' => 0.028, 'bow_m' => 0.028, 'flat_m' => 0.144, 'wall_m' => 0.020, 'cheek_m' => 0.168];

    public function testACabinetWithoutOneHasItsBaffleOnItsFront(): void
    {
        self::assertNull(SpecFactory::spec()->frontFrame);
    }

    public function testAnUnknownKeyIsRefused(): void
    {
        $this->expectException(InvalidSpecException::class);
        $this->expectExceptionMessage("geometry.front_frame: unknown key 'depth_m' (allowed: lid_m, bow_m, flat_m, wall_m, wall_inset_m, cheek_m)");

        self::arched(['depth_m' => 0.03]);
    }

    /** The arc's circle has a radius of (0.25² + 0.026²) / (2 · 0.026) = 1.214923 m, and every drawn corner lies on it. */
    public function testTheDrawnFrontEdgeIsAnArcBetweenTheCorners(): void
    {
        $outline = self::plan(self::arched())['outline_m'];

        self::assertCount(19, $outline, 'sixteen pieces, and the two corners at the back');
        self::assertEqualsWithDelta([-0.25, -0.234], $outline[0], 1e-9);
        self::assertEqualsWithDelta([0.0, -0.26], $outline[8], 1e-9, 'its middle keeps the declared depth');
        self::assertEqualsWithDelta([0.25, -0.234], $outline[16], 1e-9);
        self::assertEqualsWithDelta([0.1725, 0.26], $outline[17], 1e-9);
        self::assertEqualsWithDelta([-0.1725, 0.26], $outline[18], 1e-9);

        foreach (array_slice($outline, 0, 17) as $index => [$x, $y]) {
            self::assertEqualsWithDelta(1.214923077, hypot($x, $y + 0.26 - 1.214923077), 1e-8, "corner {$index}");
        }
    }

    public function testAFlatMiddlePieceMakesItThreeStraightPieces(): void
    {
        self::assertEqualsWithDelta([
            [-0.25, -0.232],
            [-0.072, -0.26],
            [0.072, -0.26],
            [0.25, -0.232],
            [0.1725, 0.26],
            [-0.1725, 0.26],
        ], self::plan(self::stepped())['outline_m'], 1e-9);
    }

    /** No neighbour reaches the arc between its corners and its middle, so the solve reads only those. */
    public function testTheContactSolveReadsTheCornersAndTheMiddleOfTheArc(): void
    {
        self::assertEqualsWithDelta(
            self::atFloorAndLid([[-0.25, -0.234], [0.0, -0.26], [0.25, -0.234], [0.1725, 0.26], [-0.1725, 0.26]]),
            self::arched()->contactCorners(),
            1e-9,
        );
    }

    public function testTheContactSolveReadsEveryCornerOfStraightPieces(): void
    {
        $spec = self::stepped();

        self::assertSame(self::atFloorAndLid(self::plan($spec)['outline_m']), $spec->contactCorners());
    }

    public function testTheBaffleShowsWhatTheSideWallsLeaveOfTheWidth(): void
    {
        $arched = self::arched();

        // 19 mm behind the corners each side has come in by 19 · 0.0775 / 0.494 = 2.98 mm, and a 15 mm wall standing
        // at that taper takes 15.18 mm of the width.
        self::assertEqualsWithDelta(
            [0.463672, 0.924],
            $arched->frontFrame?->openingM($arched->dimensions, $arched->backWidth, 0.045),
            1e-6,
        );

        $spec = self::stepped();

        // 29 mm behind the corners each side has come in by 29 · 0.0775 / 0.492 = 4.57 mm, and a 20 mm wall standing
        // at that taper takes 20.25 mm of the width.
        self::assertEqualsWithDelta(
            [0.450371, 0.904],
            $spec->frontFrame?->openingM($spec->dimensions, $spec->backWidth, 0.057),
            1e-6,
        );
    }

    /**
     * The same outline on the floor and under the lid. It starts 10 mm ahead of the front, crosses the whole cabinet up
     * to the walls' edges 36 mm behind it and follows the walls' inner faces from there to the baffle.
     */
    public function testStraightWallsEndInOneEdgeFromTheFloorToTheLid(): void
    {
        $ring = static fn (float $z): array => [
            [0.26, -0.27, $z],
            [0.26, -0.224, $z],
            [0.233248, -0.224, $z],
            [0.231836, -0.215, $z],
            [-0.231836, -0.215, $z],
            [-0.233248, -0.224, $z],
            [-0.26, -0.224, $z],
            [-0.26, -0.27, $z],
        ];

        self::assertEqualsWithDelta([$ring(0.018), $ring(0.942)], self::plan(self::arched())['recess_m'], 1e-6);
    }

    public function testWallsThatStepBackMeetTheBaffleAtFortyFiveDegrees(): void
    {
        [$ahead, $onBaffle] = self::plan(self::stepped())['recess_m'];

        self::assertEqualsWithDelta(-0.27, $ahead[0][1], 1e-9, 'the cutter starts ahead of the front');
        self::assertEqualsWithDelta(-0.203, $onBaffle[0][1], 1e-9, 'and ends on the baffle, 57 mm behind it');

        // Flush with the corners for 168 mm, and the corners stand 28 mm behind the front.
        self::assertEqualsWithDelta(0.130, $ahead[2][2], 1e-9);
        self::assertEqualsWithDelta(0.197, $onBaffle[2][2], 1e-9);
        self::assertEqualsWithDelta($onBaffle[2][1] - $ahead[2][1], $onBaffle[2][2] - $ahead[2][2], 1e-9);
    }

    /** The builder joins the two rings with one face per side, which a bent one would fold unpredictably. */
    public function testEveryFaceBetweenTheTwoRingsIsFlat(): void
    {
        [$ahead, $onBaffle] = self::plan(self::stepped())['recess_m'];

        self::assertCount(12, $ahead);
        self::assertCount(12, $onBaffle);

        foreach (array_keys($ahead) as $index) {
            $next = ($index + 1) % 12;
            $along = self::between($ahead[$index], $ahead[$next]);
            $back = self::between($ahead[$index], $onBaffle[$index]);
            $across = self::between($ahead[$index], $onBaffle[$next]);

            // The volume the four corners span, which is nothing once they share a plane.
            $volume = $along[0] * ($back[1] * $across[2] - $back[2] * $across[1])
                - $along[1] * ($back[0] * $across[2] - $back[2] * $across[0])
                + $along[2] * ($back[0] * $across[1] - $back[1] * $across[0]);

            self::assertEqualsWithDelta(0.0, $volume, 1e-12, "face {$index}");
        }
    }

    /** A spec holds what its file says until the validator has spoken, and a scene may be laid out before that. */
    public function testABowOfNothingIsAStraightEdge(): void
    {
        $spec = self::arched(['bow_m' => 0.0]);

        self::assertEqualsWithDelta(
            [[-0.25, -0.26], [0.0, -0.26], [0.25, -0.26], [0.1725, 0.26], [-0.1725, 0.26]],
            $spec->frontFrame?->outline($spec->dimensions, $spec->backWidth, 2),
            1e-6,
        );
    }

    /** The validator reads the frame from here, so a key nobody wrote must not reach it as a value of nothing. */
    public function testAFrameReportsOnlyTheKeysItsSpecStates(): void
    {
        self::assertSame(self::ARC, self::arched()->frontFrame?->toArray());
        self::assertSame(self::STEPPED, self::stepped()->frontFrame?->toArray());
    }

    public function testACopyOfTheSpecKeepsItsFrame(): void
    {
        $spec = self::arched();

        self::assertNotNull($spec->frontFrame);
        self::assertSame($spec->frontFrame, $spec->withQuantity(7)->frontFrame);
    }

    /**
     * @param array<string, float> $frame merged over the Tecnare's own
     */
    private static function arched(array $frame = []): DeviceSpec
    {
        return self::spec([...self::ARC, ...$frame], 0.045);
    }

    private static function stepped(): DeviceSpec
    {
        return self::spec(self::STEPPED, 0.057);
    }

    /**
     * @param array<string, float> $frame
     */
    private static function spec(array $frame, float $insetM): DeviceSpec
    {
        return SpecFactory::spec([
            'geometry' => [
                'shape' => 'trapezoid',
                'dimensions_m' => ['width' => 0.5, 'height' => 0.96, 'depth' => 0.52],
                'back_width_m' => 0.345,
                'front_frame' => $frame,
            ],
            'appearance' => ['grille' => null],
            'audio' => ['layout' => ['provenance' => 'estimated', 'inset_m' => $insetM, 'features' => [
                ['id' => 'lf', 'kind' => 'horn', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.42, 0.64], 'throat_in' => 10.0, 'depth_m' => 0.2],
            ]]],
        ]);
    }

    /**
     * What the bpy side gets to draw the frame from.
     *
     * @return array<string, mixed>
     */
    private static function plan(DeviceSpec $spec): array
    {
        return BuildPlan::forSpec($spec, '/g.glb', '/b.blend')['geometry']['front_frame'];
    }

    /**
     * @param list<array{float, float}> $corners
     *
     * @return list<array{float, float, float}>
     */
    private static function atFloorAndLid(array $corners): array
    {
        $points = [];
        foreach ($corners as [$x, $y]) {
            $points[] = [$x, $y, 0.0];
            $points[] = [$x, $y, 0.96];
        }

        return $points;
    }

    /**
     * @param array{float, float, float} $from
     * @param array{float, float, float} $to
     *
     * @return array{float, float, float}
     */
    private static function between(array $from, array $to): array
    {
        return [$to[0] - $from[0], $to[1] - $from[1], $to[2] - $from[2]];
    }
}
