<?php

declare(strict_types=1);

namespace App\Tests\Spec;

use App\Build\BuildPlan;
use App\Spec\DeviceSpec;
use App\Spec\InvalidSpecException;
use App\Spec\SpecValidator;
use App\Spec\Violation;
use App\Tests\Support\SpecFactory;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * A handle recess whose shape and places the spec states, next to the plain names of `physical.handles`.
 *
 * The two shapes are those of our tops: a Tecnare's upright oval of 46 x 111 mm, and the concave square of the
 * self-built one, 112 mm over tips of 13 mm radius with sides that curve in by 13 mm. The expected figures are worked
 * out by hand.
 */
final class HandleRecessTest extends TestCase
{
    private const OVAL = ['size_m' => [0.046, 0.111], 'radius_m' => 0.023, 'depth_m' => 0.015];

    private const CONCAVE = ['size_m' => [0.112, 0.112], 'radius_m' => 0.013, 'dent_m' => 0.013, 'depth_m' => 0.015];

    public function testAPlainNameReachesThePlanAsItIs(): void
    {
        self::assertSame(['left', 'top'], self::plan(self::cabinet(['left', 'top'])));
    }

    public function testARecessIsCutAtEveryPlaceOfEveryFace(): void
    {
        $handles = self::plan(self::cabinet([
            'back',
            ['faces' => ['left', 'right'], 'at_m' => [[0.1, 0.2], [0.1, 0.7]], ...self::OVAL],
        ]));

        self::assertCount(5, $handles, 'the plain name and two places on two sides');
        self::assertSame('back', $handles[0]);
        self::assertSame(
            [[-1, 0.2], [-1, 0.7], [1, 0.2], [1, 0.7]],
            array_map(static fn (array $rings): array => [self::middle($rings[0])[0] <=> 0.0, round(self::middle($rings[0])[2], 9)], array_slice($handles, 1)),
        );
    }

    /**
     * On the 0.5 x 0.96 x 0.52 box, for a recess whose first direction is the shorter one.
     *
     * @param array{float, float} $at
     * @param array{float, float, float} $middle of the ring outside the wall
     * @param array{float, float, float} $extent of that ring
     */
    #[DataProvider('faces')]
    public function testItsTwoDirectionsFollowTheFace(string $face, array $at, array $middle, array $extent): void
    {
        [[$outside, $floor]] = self::plan(self::cabinet([['faces' => [$face], 'at_m' => [$at], ...self::OVAL]], tapered: false));

        self::assertEqualsWithDelta($middle, self::middle($outside), 1e-9);
        self::assertEqualsWithDelta($extent, self::extent($outside), 1e-9);
        self::assertEqualsWithDelta($extent, self::extent($floor), 1e-9);
        self::assertEqualsWithDelta(0.025, self::distance(self::middle($outside), self::middle($floor)), 1e-9);
    }

    /**
     * @return iterable<string, array{string, array{float, float}, array{float, float, float}, array{float, float, float}}>
     */
    public static function faces(): iterable
    {
        yield 'left' => ['left', [0.1, 0.7], [-0.26, 0.1, 0.7], [0.0, 0.046, 0.111]];
        yield 'right' => ['right', [0.1, 0.7], [0.26, 0.1, 0.7], [0.0, 0.046, 0.111]];
        yield 'back' => ['back', [0.1, 0.7], [0.1, 0.27, 0.7], [0.046, 0.0, 0.111]];
        yield 'top' => ['top', [0.1, -0.05], [0.1, -0.05, 0.97], [0.046, 0.111, 0.0]];
    }

    /** The wall comes in by 77.5 mm on 494 mm, and 396 mm behind its front corner it stands 187.9 mm from the middle. */
    public function testItStandsSquareInAWallThatTapers(): void
    {
        [$left, $right] = self::plan(self::cabinet([['faces' => ['left', 'right'], 'at_m' => [[0.162, 0.219]], ...self::OVAL]]));
        $offWall = static fn (array $corner): float => (($corner[0] - 0.25) * 494 + ($corner[1] + 0.234) * 77.5) / hypot(494, 77.5);

        foreach ($right[0] as $index => $corner) {
            self::assertEqualsWithDelta(0.010, $offWall($corner), 1e-9, 'one ring stands outside the wall');
            self::assertEqualsWithDelta(-0.015, $offWall($right[1][$index]), 1e-9, 'and one on the floor of the recess');
            self::assertEqualsWithDelta([-$corner[0], $corner[1], $corner[2]], $left[0][$index], 1e-12);
        }

        [$out, $in] = array_map(self::middle(...), $right);
        self::assertEqualsWithDelta(
            [0.187874, 0.162, 0.219],
            array_map(static fn (float $a, float $b): float => (15 * $a + 10 * $b) / 25, $out, $in),
            1e-6,
            'its middle lies on the wall where the spec puts it',
        );
    }

    public function testAnOvalHasTwoHalfCirclesForItsEnds(): void
    {
        foreach (self::outline(self::OVAL) as [$x, $y]) {
            self::assertEqualsWithDelta(0.023, hypot($x, abs($y) - 0.0325), 1e-9);
        }
    }

    /** The sides' arcs have a radius of (43² + 13²) / (2 · 13) − 13 = 64.615 mm around a point 107.615 mm away. */
    public function testAConcaveSquareTouchesItsSizeOnlyWithItsTips(): void
    {
        $outline = self::outline(self::CONCAVE);
        $onAxis = 0;
        foreach ($outline as [$x, $y]) {
            $far = max(abs($x), abs($y));
            $near = min(abs($x), abs($y));
            $offTip = abs(hypot($far - 0.043, $near - 0.043) - 0.013);
            $offSide = abs(hypot(0.107615385 - $far, $near) - 0.064615385);
            self::assertLessThan(1e-8, min($offTip, $offSide));

            if ($near < 1e-9) {
                self::assertEqualsWithDelta(0.043, $far, 1e-9, 'the middle of a side lies 13 mm inside the tips');
                ++$onAxis;
            }
        }

        self::assertSame(4, $onAxis);
        self::assertEqualsWithDelta([0.112, 0.112], array_slice(self::extent($outline), 0, 2), 2e-4, 'its arcs are drawn as straight pieces');
    }

    /** Two arcs that meet share one corner there, and none of them meets the next at an angle. */
    #[DataProvider('shapes')]
    public function testTheOutlineIsSmooth(array $shape): void
    {
        $outline = self::outline($shape);
        $count = count($outline);
        foreach ($outline as $index => $corner) {
            $before = $outline[($index + $count - 1) % $count];
            $after = $outline[($index + 1) % $count];
            self::assertGreaterThan(1e-4, self::distance($before, $corner));

            $turn = atan2($after[1] - $corner[1], $after[0] - $corner[0]) - atan2($corner[1] - $before[1], $corner[0] - $before[0]);
            self::assertLessThan(20.0, abs(rad2deg(atan2(sin($turn), cos($turn)))));
        }
    }

    /**
     * @return iterable<string, array{array<string, mixed>}>
     */
    public static function shapes(): iterable
    {
        yield 'an oval' => [self::OVAL];
        yield 'a concave square' => [self::CONCAVE];
        yield 'a rounded rectangle' => [['size_m' => [0.13, 0.05], 'radius_m' => 0.01, 'depth_m' => 0.02]];
    }

    public function testACopyOfTheSpecKeepsItsHandles(): void
    {
        $spec = self::cabinet(['left', ['faces' => ['top'], 'at_m' => [[0.0, 0.0]], ...self::OVAL]]);

        self::assertCount(2, $spec->handles);
        self::assertSame($spec->handles, $spec->withQuantity(7)->handles);
    }

    public function testAnUnknownKeyIsRefused(): void
    {
        $this->expectException(InvalidSpecException::class);
        $this->expectExceptionMessage("physical.handles: unknown key 'face' (allowed: faces, at_m, size_m, radius_m, dent_m, depth_m)");

        self::cabinet([['face' => 'left', 'at_m' => [[0.1, 0.2]], ...self::OVAL]]);
    }

    public function testASizeNeedsTwoNumbers(): void
    {
        $this->expectException(InvalidSpecException::class);
        $this->expectExceptionMessage('physical.handles: size_m needs two numbers');

        self::cabinet([['faces' => ['left'], 'at_m' => [[0.1, 0.2]], ...self::OVAL, 'size_m' => [0.1]]]);
    }

    public function testBothShapesOfOurTopsAreValid(): void
    {
        self::assertSame([], self::violations(self::cabinet([
            ['faces' => ['left', 'right'], 'at_m' => [[0.162, 0.219], [0.162, 0.744]], ...self::OVAL],
            ['faces' => ['top', 'back'], 'at_m' => [[0.0, 0.158]], ...self::CONCAVE],
        ])));
    }

    /**
     * @param array<string, mixed> $recess merged over a valid oval in the right side
     * @param array<string, mixed> $overrides on the spec
     */
    #[DataProvider('rejectionCases')]
    public function testRejects(array $recess, string $expected, array $overrides = []): void
    {
        $spec = self::cabinet([['faces' => ['right'], 'at_m' => [[0.1, 0.5]], ...self::OVAL, ...$recess]], overrides: $overrides);

        self::assertSame([$expected], self::violations($spec));
    }

    /**
     * @return iterable<string, array{0: array<string, mixed>, 1: string, 2?: array<string, mixed>}>
     */
    public static function rejectionCases(): iterable
    {
        yield 'a face that does not exist' => [
            ['faces' => ['right', 'bottom']],
            "physical.handles: face 'bottom' must be one of left, right, back, top",
        ];
        yield 'no face' => [['faces' => []], 'physical.handles: a stated recess needs at least one entry in faces and one in at_m'];
        yield 'no place' => [['at_m' => []], 'physical.handles: a stated recess needs at least one entry in faces and one in at_m'];
        yield 'no height' => [['size_m' => [0.046, 0.0]], 'physical.handles: size_m must be greater than 0, got 0'];
        yield 'no radius' => [['radius_m' => 0], 'physical.handles: radius_m must be greater than 0, got 0'];
        yield 'no depth' => [['depth_m' => 0], 'physical.handles: depth_m must be greater than 0, got 0'];
        yield 'tips wider than the recess' => [
            ['radius_m' => 0.03],
            'physical.handles: radius_m (0.03) must not exceed half the shorter side of size_m (0.023)',
        ];
        yield 'a dent in an oval, which has no side to bend' => [
            ['dent_m' => 0.005],
            'physical.handles: dent_m (0.005) does not fit between the tips of the recess',
        ];
        yield 'a dent that pinches the tips off' => [
            [...self::CONCAVE, 'dent_m' => 0.018],
            'physical.handles: dent_m (0.018) does not fit between the tips of the recess',
        ];
        yield 'a dent behind the point where two tips meet' => [
            [...self::CONCAVE, 'radius_m' => 0.04, 'dent_m' => 0.005],
            'physical.handles: dent_m (0.005) does not fit between the tips of the recess',
        ];
        yield 'a bulge instead of a dent' => [
            ['dent_m' => -0.005],
            'physical.handles: dent_m (-0.005) does not fit between the tips of the recess',
        ];
        yield 'millimetres instead of metres' => [['depth_m' => 15], 'physical.handles: a stated recess reaches out of the cabinet'];
        yield 'over the edge of the back' => [['at_m' => [[0.25, 0.5]]], 'physical.handles: a stated recess reaches out of the cabinet'];
        yield 'over the edge of the lid' => [['at_m' => [[0.1, 0.93]]], 'physical.handles: a stated recess reaches out of the cabinet'];
        yield 'on the lid beside a tapered side' => [
            ['faces' => ['top'], 'at_m' => [[0.18, 0.15]]],
            'physical.handles: a stated recess reaches out of the cabinet',
        ];
        yield 'on an imported mesh' => [
            [],
            "physical.handles: a stated recess needs a generated shell of shape 'box' or 'trapezoid'",
            ['geometry' => ['shape' => 'box', 'dimensions_m' => ['width' => 0.5, 'height' => 0.96, 'depth' => 0.52]], 'mesh_override' => ['path' => 'meshes/x.obj']],
        ];
    }

    public function testAPlainNameHasToBeAFaceToo(): void
    {
        self::assertSame(
            ["physical.handles: face 'bottom' must be one of left, right, back, top"],
            self::violations(self::cabinet(['left', 'bottom'])),
        );
    }

    /**
     * A cabinet of our tops' size, tapered like them behind an arc that falls back 26 mm, or a plain box.
     *
     * @param list<string|array<string, mixed>> $handles
     * @param array<string, mixed> $overrides
     */
    private static function cabinet(array $handles, bool $tapered = true, array $overrides = []): DeviceSpec
    {
        $geometry = ['dimensions_m' => ['width' => 0.5, 'height' => 0.96, 'depth' => 0.52]];
        $frame = ['lid_m' => 0.018, 'bow_m' => 0.026, 'wall_m' => 0.015, 'wall_inset_m' => 0.036];

        return SpecFactory::spec([
            'geometry' => $tapered && [] === $overrides
                ? [...$geometry, 'shape' => 'trapezoid', 'back_width_m' => 0.345, 'front_frame' => $frame]
                : $geometry,
            'appearance' => ['grille' => null],
            'audio' => $tapered && [] === $overrides ? ['layout' => ['provenance' => 'estimated', 'inset_m' => 0.045, 'features' => [
                ['id' => 'lf', 'kind' => 'horn', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.42, 0.64], 'throat_in' => 8.6, 'depth_m' => 0.2],
            ]]] : [],
            'physical' => ['handles' => $handles],
            ...$overrides,
        ]);
    }

    /**
     * What the bpy side gets to cut the handles from.
     *
     * @return list<mixed>
     */
    private static function plan(DeviceSpec $spec): array
    {
        return BuildPlan::forSpec($spec, '/g.glb', '/b.blend')['physical']['handles'];
    }

    /**
     * The outline of a shape around its own middle, read off a recess in the middle of a box's lid.
     *
     * @param array<string, mixed> $shape
     *
     * @return list<array{float, float, float}>
     */
    private static function outline(array $shape): array
    {
        return self::plan(self::cabinet([['faces' => ['top'], 'at_m' => [[0.0, 0.0]], ...$shape]], tapered: false))[0][1];
    }

    /**
     * @return list<string>
     */
    private static function violations(DeviceSpec $spec): array
    {
        $messages = array_map(static fn (Violation $violation): string => $violation->message, (new SpecValidator('/project'))->validate([$spec]));

        return array_values(array_filter($messages, static fn (string $message): bool => str_starts_with($message, 'physical.handles')));
    }

    /**
     * @param list<array{float, float, float}> $corners
     *
     * @return array{float, float, float} the middle of the box around them
     */
    private static function middle(array $corners): array
    {
        return array_map(static fn (int $axis): float => (max(array_column($corners, $axis)) + min(array_column($corners, $axis))) / 2, [0, 1, 2]);
    }

    /**
     * @param list<array{float, float, float}> $corners
     *
     * @return array{float, float, float}
     */
    private static function extent(array $corners): array
    {
        return array_map(static fn (int $axis): float => max(array_column($corners, $axis)) - min(array_column($corners, $axis)), [0, 1, 2]);
    }

    /**
     * @param array{float, float, float} $from
     * @param array{float, float, float} $to
     */
    private static function distance(array $from, array $to): float
    {
        return sqrt(($to[0] - $from[0]) ** 2 + ($to[1] - $from[1]) ** 2 + ($to[2] - $from[2]) ** 2);
    }
}
