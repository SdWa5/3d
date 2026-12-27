<?php

declare(strict_types=1);

namespace App\Tests\Spec;

use App\Build\BuildPlan;
use App\Spec\ArrayReader;
use App\Spec\BodyPart;
use App\Spec\DeviceSpec;
use App\Spec\InvalidSpecException;
use App\Spec\SpecValidator;
use App\Spec\Violation;
use App\Tests\Support\SpecFactory;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * A device whose spec lists the boxes and tubes it is put together from.
 *
 * The fixture is a lamp of 0.4 x 0.1 x 0.2 m: a housing as wide as the lamp, a shining field that makes its front,
 * and a round foot of 20 mm that it stands on.
 */
final class BodyPartTest extends TestCase
{
    private const HOUSING = ['id' => 'housing', 'at_m' => [0.0, 0.001, 0.11], 'size_m' => [0.4, 0.098, 0.18]];

    private const FIELD = [
        'id' => 'field',
        'at_m' => [0.0, -0.049, 0.11],
        'size_m' => [0.3, 0.002, 0.1],
        'color' => '#ffffff',
        'glow' => 6.0,
    ];

    private const FOOT = ['id' => 'foot', 'at_m' => [0.0, 0.0, 0.0], 'to_m' => [0.0, 0.0, 0.02], 'diameter_m' => 0.05];

    public function testPartsThatFillTheStatedBoxAreValid(): void
    {
        self::assertSame([], self::violations(self::lamp()));
    }

    /** The bpy side reads every key, so what a part leaves unstated has to be there as null. */
    public function testEveryPartReachesThePlanInFull(): void
    {
        $parts = BuildPlan::forSpec(self::lamp(), '/g.glb', '/b.blend')['geometry']['parts'];

        $box = ['to_m' => null, 'diameter_m' => null, 'color' => null, 'glow' => 0.0];
        $tube = ['size_m' => null, 'color' => null, 'glow' => 0.0];
        self::assertEquals([[...$box, ...self::HOUSING], [...$box, ...self::FIELD], [...$tube, ...self::FOOT]], $parts);
    }

    public function testACopyOfTheSpecKeepsItsParts(): void
    {
        $spec = self::lamp();

        self::assertCount(3, $spec->parts);
        self::assertSame($spec->parts, $spec->withQuantity(7)->parts);
    }

    /**
     * Along a 3-4-5 triangle the round ends reach out by the radius of 50 mm on the axis across the tube, and by four
     * and three fifths of it on the other two.
     */
    public function testALeaningTubeReachesOutByItsRoundEnds(): void
    {
        $tube = ['id' => 'arm', 'at_m' => [0.0, 0.3, 0.0], 'to_m' => [0.0, 0.0, 0.4], 'diameter_m' => 0.1];

        [$low, $high] = BodyPart::fromReader(new ArrayReader($tube))->extent();
        self::assertEqualsWithDelta([-0.05, -0.04, -0.03], $low, 1e-12);
        self::assertEqualsWithDelta([0.05, 0.34, 0.43], $high, 1e-12);
    }

    /**
     * @param array<string, mixed> $geometry
     */
    #[DataProvider('rejectionCases')]
    public function testRejects(array $geometry, string $expected): void
    {
        self::assertSame([$expected], self::violations(self::lamp($geometry)));
    }

    /**
     * @return iterable<string, array{array<string, mixed>, string}>
     */
    public static function rejectionCases(): iterable
    {
        yield 'no list' => [['parts' => []], "geometry.parts is required for shape 'parts'"];
        yield 'a list on another shape' => [
            ['shape' => 'box'],
            "geometry.parts only applies to shape 'parts', not 'box'",
        ];
        yield 'one name twice' => [
            self::with(['id' => 'housing'], self::FIELD),
            'geometry.parts.housing: two parts have this id',
        ];
        yield 'a box without thickness' => [
            self::with(['size_m' => [0.3, 0.0, 0.1]], self::FIELD),
            'geometry.parts.field: every size must be greater than 0, got 0',
        ];
        yield 'a tube without thickness' => [
            self::with(['diameter_m' => 0.0], self::FOOT),
            'geometry.parts.foot: every size must be greater than 0, got 0',
        ];
        yield 'a tube that ends where it starts' => [
            self::with(['to_m' => [0.0, 0.0, 0.0]], self::FOOT),
            'geometry.parts.foot: every size must be greater than 0, got 0',
        ];
        yield 'a colour by name' => [
            self::with(['color' => 'white'], self::FIELD),
            "geometry.parts.field: color 'white' must be a #rrggbb hex colour",
        ];
        yield 'a field so bright that a picture shows a white patch' => [
            self::with(['glow' => 60], self::FIELD),
            'geometry.parts.field: glow (60) must lie between 0 and 50',
        ];
        yield 'a light in the colour of the housing' => [
            self::with(['color' => null], self::FIELD),
            'geometry.parts.field: a part with a glow needs a color of its own',
        ];
        yield 'a part outside the box' => [
            self::with(['at_m' => [0.01, 0.001, 0.11]], self::HOUSING),
            'geometry.parts reach from -0.19 to 0.21 m in width, '
                .'but geometry.dimensions_m.width (0.4) asks for -0.2 to 0.2',
        ];
        yield 'a box larger than its parts' => [
            ['dimensions_m' => ['width' => 0.4, 'height' => 0.25, 'depth' => 0.1]],
            'geometry.parts reach from 0 to 0.2 m in height, '
                .'but geometry.dimensions_m.height (0.25) asks for 0 to 0.25',
        ];
    }

    /**
     * @param array<string, mixed> $part
     */
    #[DataProvider('unreadableCases')]
    public function testRefusesWhileParsing(array $part, string $expected): void
    {
        $this->expectException(InvalidSpecException::class);
        $this->expectExceptionMessage($expected);

        self::lamp(['parts' => [$part]]);
    }

    /**
     * @return iterable<string, array{array<string, mixed>, string}>
     */
    public static function unreadableCases(): iterable
    {
        $neither = 'geometry.parts.foot: state size_m for a box, or to_m and diameter_m for a tube';

        yield 'no name' => [['at_m' => [0.0, 0.0, 0.0]], 'geometry.parts[0].id: expected a non-empty string'];
        yield 'a misspelled key' => [
            [...self::FOOT, 'colour' => '#ffffff'],
            "geometry.parts.foot: unknown key 'colour' (allowed: id, at_m, size_m, to_m, diameter_m, color, glow)",
        ];
        yield 'box and tube at once' => [[...self::FOOT, 'size_m' => [0.1, 0.1, 0.1]], $neither];
        yield 'neither of the two' => [['id' => 'foot', 'at_m' => [0.0, 0.0, 0.0]], $neither];
        yield 'a tube of no diameter' => [
            ['id' => 'foot', 'at_m' => [0.0, 0.0, 0.0], 'to_m' => [0.0, 0.0, 0.1]],
            $neither,
        ];
        yield 'a box with a diameter' => [[...self::HOUSING, 'id' => 'foot', 'diameter_m' => 0.1], $neither];
        yield 'two numbers for a place' => [
            [...self::FOOT, 'at_m' => [0.0, 0.0]],
            'geometry.parts[0].at_m: expected [x, y, z]',
        ];
    }

    /**
     * @param array<string, mixed> $geometry merged over the lamp's
     */
    private static function lamp(array $geometry = []): DeviceSpec
    {
        return SpecFactory::spec([
            'category' => 'other',
            'subtype' => 'strobe',
            'geometry' => [
                'shape' => 'parts',
                'dimensions_m' => ['width' => 0.4, 'height' => 0.2, 'depth' => 0.1],
                'chamfer_m' => 0.0,
                'parts' => [self::HOUSING, self::FIELD, self::FOOT],
                ...$geometry,
            ],
            'appearance' => ['grille' => null],
            'physical' => ['weight_kg' => 3.9, 'handles' => []],
            'audio' => null,
        ]);
    }

    /**
     * The lamp's parts with one of them changed.
     *
     * @param array<string, mixed> $change
     * @param array<string, mixed> $of one of the three parts
     *
     * @return array{parts: list<array<string, mixed>>}
     */
    private static function with(array $change, array $of): array
    {
        return ['parts' => array_map(
            static fn (array $part): array => $part === $of ? [...$part, ...$change] : $part,
            [self::HOUSING, self::FIELD, self::FOOT],
        )];
    }

    /**
     * @return list<string>
     */
    private static function violations(DeviceSpec $spec): array
    {
        return array_map(
            static fn (Violation $violation): string => $violation->message,
            (new SpecValidator(sys_get_temp_dir()))->validate([$spec]),
        );
    }
}
