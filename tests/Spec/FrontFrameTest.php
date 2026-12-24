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
 * The fixture has the Tecnare's proportions, and the expected figures are worked out from them by hand: 0.5 m across
 * the corners, 0.345 m at the back, 0.52 m deep, and the baffle 57 mm behind the front.
 */
final class FrontFrameTest extends TestCase
{
    private const FRAME = ['lid_m' => 0.028, 'wall_m' => 0.020, 'bow_m' => 0.028, 'flat_m' => 0.144, 'cheek_m' => 0.168];

    public function testACabinetWithoutOneHasItsBaffleOnItsFront(): void
    {
        self::assertNull(SpecFactory::spec()->frontFrame);
    }

    public function testAnUnknownKeyIsRefused(): void
    {
        $this->expectException(InvalidSpecException::class);
        $this->expectExceptionMessage("geometry.front_frame: unknown key 'depth_m' (allowed: lid_m, wall_m, bow_m, flat_m, cheek_m)");

        self::spec(['depth_m' => 0.03]);
    }

    public function testTheOutlineBowsForwardAndTapersFromItsCorners(): void
    {
        self::assertEqualsWithDelta([
            [-0.072, -0.26],
            [0.072, -0.26],
            [0.25, -0.232],
            [0.1725, 0.26],
            [-0.1725, 0.26],
            [-0.25, -0.232],
        ], self::geometry()['front_frame']['outline_m'], 1e-9);
    }

    /** The contact solve reads the same corners the drawing does, at the floor and at the lid. */
    public function testTwoCabinetsTouchOnTheOutlineThatIsDrawn(): void
    {
        $expected = [];
        foreach (self::geometry()['front_frame']['outline_m'] as [$x, $y]) {
            $expected[] = [$x, $y, 0.0];
            $expected[] = [$x, $y, 0.96];
        }

        self::assertSame($expected, self::spec()->contactCorners());
    }

    public function testTheOpeningIsWhatLidFloorAndSideWallsLeaveFree(): void
    {
        $spec = self::spec();

        // 29 mm behind the corners each side has come in by 29 · 0.0775 / 0.492 = 4.57 mm, and a 20 mm wall standing
        // at that taper takes 20.25 mm of the width.
        self::assertEqualsWithDelta(
            [0.450371, 0.904],
            $spec->frontFrame?->openingM($spec->dimensions, $spec->backWidth, 0.057),
            1e-6,
        );
    }

    public function testTheSideWallsStepBackToTheBaffleAtFortyFiveDegrees(): void
    {
        [$ahead, $onBaffle] = self::geometry()['front_frame']['recess_m'];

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
        [$ahead, $onBaffle] = self::geometry()['front_frame']['recess_m'];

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

    public function testACopyOfTheSpecKeepsItsFrame(): void
    {
        $spec = self::spec();

        self::assertNotNull($spec->frontFrame);
        self::assertSame($spec->frontFrame, $spec->withQuantity(7)->frontFrame);
    }

    /**
     * @param array<string, float> $frame merged over the Tecnare's own
     */
    private static function spec(array $frame = []): DeviceSpec
    {
        return SpecFactory::spec([
            'geometry' => [
                'shape' => 'trapezoid',
                'dimensions_m' => ['width' => 0.5, 'height' => 0.96, 'depth' => 0.52],
                'back_width_m' => 0.345,
                'front_frame' => [...self::FRAME, ...$frame],
            ],
            'appearance' => ['grille' => null],
            'audio' => ['layout' => ['provenance' => 'estimated', 'inset_m' => 0.057, 'features' => [
                ['id' => 'lf', 'kind' => 'horn', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.42, 0.64], 'throat_in' => 10.0, 'depth_m' => 0.2],
            ]]],
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private static function geometry(): array
    {
        return BuildPlan::forSpec(self::spec(), '/g.glb', '/b.blend')['geometry'];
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
