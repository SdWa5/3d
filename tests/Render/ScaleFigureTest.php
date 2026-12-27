<?php

declare(strict_types=1);

namespace App\Tests\Render;

use App\Render\CameraPreset;
use App\Render\RenderPlan;
use App\Scene\Orientation;
use App\Scene\PlacedDevice;
use App\Scene\SceneSpec;
use App\Spec\InvalidSpecException;
use App\Tests\Support\SpecFactory;
use PHPUnit\Framework\TestCase;

/**
 * The person or the banana that says how large the things in a picture are.
 */
final class ScaleFigureTest extends TestCase
{
    public function testAPictureHasNoFigureUnlessAsked(): void
    {
        self::assertNull(RenderPlan::forScene([self::cabinet('sub', [0.0, 0.0, 0.0])])['scale_figure']);
        self::assertNull(RenderPlan::forScene([], forScale: true)['scale_figure'], 'nothing to stand beside');
    }

    public function testASingleSpeakerCarriesABananaNearItsFrontEdge(): void
    {
        $figure = RenderPlan::forScene([self::cabinet('sub', [2.0, 1.0, 0.0])], forScale: true)['scale_figure'];

        self::assertSame('banana', $figure['kind']);
        // 0.6 m deep about y = 1.0, so its front edge is at 0.7.
        self::assertEqualsWithDelta([2.0, 0.79, 0.9], $figure['at'], 1e-9);
    }

    /** In the middle of the two it would float above the gap between them. */
    public function testTheBananaLiesOnTheTallestOfASmallGroup(): void
    {
        $figure = RenderPlan::forScene([
            self::cabinet('low', [0.0, 0.0, 0.0], 0.4),
            self::cabinet('high', [0.7, 0.0, 0.0], 0.5),
        ], forScale: true)['scale_figure'];

        self::assertSame('banana', $figure['kind']);
        self::assertEqualsWithDelta([0.7, -0.21, 0.5], $figure['at'], 1e-9);
    }

    /** The size decides and not the count: a banana on the roof of a van says nothing. */
    public function testAnythingLargeGetsAPersonBesideIt(): void
    {
        $rig = RenderPlan::forScene([
            self::cabinet('left', [0.0, 0.0, 0.0]),
            self::cabinet('right', [2.0, 0.0, 0.0]),
        ], forScale: true)['scale_figure'];
        $van = RenderPlan::forScene([self::cabinet('van', [0.0, 0.0, 0.0], 2.5)], forScale: true)['scale_figure'];

        self::assertSame(['person', 'person'], [$rig['kind'], $van['kind']]);
        // The right cabinet ends at x = 2.3 and its front is at y = -0.3. The feet are on the floor.
        self::assertEqualsWithDelta([2.75, -0.05, 0.0], $rig['at'], 1e-9);
    }

    /** That camera stands to the right of the rig, where the person would hide its middle. */
    public function testForTheSideCameraThePersonStepsOutBeforeTheRig(): void
    {
        $figure = RenderPlan::forScene([
            self::cabinet('left', [0.0, 0.0, 0.0]),
            self::cabinet('right', [2.0, 0.0, 0.0]),
        ], CameraPreset::Side, forScale: true)['scale_figure'];

        self::assertEqualsWithDelta([2.3, -0.75, 0.0], $figure['at'], 1e-9);
    }

    public function testTheCameraStepsBackUntilThePersonIsInView(): void
    {
        $rig = [self::cabinet('left', [0.0, 0.0, 0.0]), self::cabinet('right', [2.0, 0.0, 0.0])];

        $plain = RenderPlan::forScene($rig, CameraPreset::Front);
        $scaled = RenderPlan::forScene($rig, CameraPreset::Front, forScale: true);

        // The whole person is part of what is framed: 0.58 m wide about x = 2.75, and 1.75 m tall.
        self::assertEqualsWithDelta([3.04, 0.3, 1.75], $scaled['scene_bounds']['max'], 1e-9);
        self::assertLessThan($plain['camera']['location'][1], $scaled['camera']['location'][1]);
    }

    public function testASceneAsksForItWithAKeyOfItsOwn(): void
    {
        $scene = ['id' => 'rig', 'name' => 'A rig', 'placements' => []];

        self::assertFalse(SceneSpec::fromArray($scene, 'rig.yaml')->forScale);
        self::assertTrue(SceneSpec::fromArray($scene + ['for_scale' => true], 'rig.yaml')->forScale);

        $this->expectException(InvalidSpecException::class);
        $this->expectExceptionMessage('for_scale');
        SceneSpec::fromArray($scene + ['for_scale' => 'banana'], 'rig.yaml');
    }

    /**
     * @param array{float, float, float} $at
     */
    private static function cabinet(string $id, array $at, float $height = 0.9): PlacedDevice
    {
        $spec = SpecFactory::spec([
            'geometry' => ['dimensions_m' => ['width' => 0.6, 'height' => $height, 'depth' => 0.6]],
        ]);

        return new PlacedDevice($id, $spec, $at, new Orientation());
    }
}
