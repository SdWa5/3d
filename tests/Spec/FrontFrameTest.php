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
 * the corners, 0.345 m at the back, 0.52 m deep, an edge that falls back 26 mm, and the baffle 35 mm behind its middle.
 */
final class FrontFrameTest extends TestCase
{
    private const FRAME = ['lid_m' => 0.018, 'bow_m' => 0.026];

    public function testACabinetWithoutOneHasItsBaffleOnItsFront(): void
    {
        self::assertNull(SpecFactory::spec()->frontFrame);
    }

    public function testAnUnknownKeyIsRefused(): void
    {
        $this->expectException(InvalidSpecException::class);
        $this->expectExceptionMessage("geometry.front_frame: unknown key 'wall_m' (allowed: lid_m, bow_m)");

        self::spec(['wall_m' => 0.02]);
    }

    /** The arc's circle has a radius of (0.25² + 0.026²) / (2 · 0.026) = 1.214923 m, and every drawn corner lies on it. */
    public function testTheDrawnFrontEdgeIsAnArcBetweenTheCorners(): void
    {
        $outline = self::geometry()['front_frame']['outline_m'];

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

    /** No neighbour reaches the arc between its corners and its middle, so the solve reads only those. */
    public function testTheContactSolveReadsTheCornersAndTheMiddleOfTheArc(): void
    {
        $expected = [];
        foreach ([[-0.25, -0.234], [0.0, -0.26], [0.25, -0.234], [0.1725, 0.26], [-0.1725, 0.26]] as [$x, $y]) {
            $expected[] = [$x, $y, 0.0];
            $expected[] = [$x, $y, 0.96];
        }

        self::assertEqualsWithDelta($expected, self::spec()->contactCorners(), 1e-9);
    }

    public function testTheOpeningIsWhatLidAndFloorLeaveFreeAcrossTheWholeWidth(): void
    {
        $spec = self::spec();

        // 9 mm behind the corners each side has come in by 9 · 0.0775 / 0.494 = 1.41 mm.
        self::assertEqualsWithDelta(
            [0.497176, 0.924],
            $spec->frontFrame?->openingM($spec->dimensions, $spec->backWidth, 0.035),
            1e-6,
        );
    }

    /** The side walls end where the baffle stands, so the cutter is a plain box across the whole width. */
    public function testTheRecessEndsOnTheBaffleBetweenLidAndFloor(): void
    {
        self::assertEqualsWithDelta(
            [[-0.26, -0.27, 0.018], [0.26, -0.225, 0.942]],
            self::geometry()['front_frame']['recess_m'],
            1e-9,
        );
    }

    /** A spec holds what its file says until the validator has spoken, and a scene may be laid out before that. */
    public function testABowOfNothingIsAStraightEdge(): void
    {
        $spec = self::spec(['bow_m' => 0.0]);

        self::assertEqualsWithDelta(
            [[-0.25, -0.26], [0.0, -0.26], [0.25, -0.26], [0.1725, 0.26], [-0.1725, 0.26]],
            $spec->frontFrame?->outline($spec->dimensions, $spec->backWidth, 2),
            1e-6,
        );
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
            'audio' => ['layout' => ['provenance' => 'estimated', 'inset_m' => 0.035, 'features' => [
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
}
