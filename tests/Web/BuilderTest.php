<?php

declare(strict_types=1);

namespace App\Tests\Web;

use App\Spec\InvalidSpecException;
use App\Tests\Support\SpecFactory;
use App\Web\Builder;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Yaml\Yaml;

/** Walls of cubes with an edge of 1 m, so every height below is the number of cubes under it. */
final class BuilderTest extends TestCase
{
    private const PAIR = [
        ['id' => 'p1', 'device' => 'cube', 'at' => [0.0, 0.0]],
        ['id' => 'p2', 'device' => 'cube', 'at' => [1.0, 0.0]],
    ];

    private const BRIDGE = [...self::PAIR, ['id' => 'p3', 'device' => 'cube', 'at' => [0.5, 0.0], 'on' => 'p1']];

    public function testADroppedCabinetLandsOnTheHighestTopBelowIt(): void
    {
        $wall = self::edited(self::PAIR, ['device' => 'cube', 'at' => [0.5, 0.0]]);

        self::assertSame(['p1' => 0.0, 'p2' => 0.0, 'p3' => 1.0], self::heights($wall));
        self::assertSame('p1', $wall['rows'][2]['on']);
        self::assertSame([], $wall['faults']);
        self::assertSame(['items' => 3, 'weight_kg' => 102.0, 'width_m' => 2.0, 'depth_m' => 1.0, 'height_m' => 2.0], $wall['totals']);
        self::assertSame([['device' => 'cube', 'used' => 3, 'listed' => 2]], $wall['stock']);
    }

    public function testALoadKeepsTheSupportThatStays(): void
    {
        $wall = self::edited(self::BRIDGE, ['id' => 'p1', 'device' => 'cube', 'at' => [-4.0, 0.0]]);

        self::assertSame(1.0, self::heights($wall)['p3']);
        self::assertSame('p2', self::row($wall, 'p3')['on']);
    }

    public function testALoadFallsWhenItsLastSupportGoes(): void
    {
        $wall = self::edited(self::edited(self::BRIDGE, ['id' => 'p1', 'remove' => true])['rows'], ['id' => 'p2', 'remove' => true]);

        self::assertSame(['p3' => 0.0], self::heights($wall));
    }

    public function testALoadDoesNotClimbOntoWhatStoodBesideIt(): void
    {
        // Turned a little, the box of the one on p2 reaches over its neighbour and over p1.
        $rows = [
            ...self::PAIR,
            ['id' => 'p3', 'device' => 'cube', 'at' => [1.0, 0.0], 'on' => 'p2', 'yaw_deg' => 10.0],
            ['id' => 'p4', 'device' => 'cube', 'at' => [0.0, 0.0], 'on' => 'p1'],
        ];

        self::assertSame(['p2' => 0.0, 'p4' => 0.0, 'p3' => 1.0], self::heights(self::edited($rows, ['id' => 'p1', 'remove' => true])));
    }

    public function testALoadIsNoPlaceForItsOwnSupportToLand(): void
    {
        $wall = self::edited(self::BRIDGE, ['id' => 'p1', 'device' => 'cube', 'at' => [-0.1, 0.0]]);

        self::assertSame(['p2' => 0.0, 'p1' => 0.0, 'p3' => 1.0], self::heights($wall));
    }

    public function testACabinetTurnedWhereItStandsDoesNotJumpOntoItsNeighbour(): void
    {
        $turned = ['id' => 'p2', 'device' => 'cube', 'at' => [1.0, 0.0], 'yaw_deg' => 45.0];

        self::assertSame(0.0, self::heights(self::edited(self::PAIR, ['on' => 'floor'] + $turned))['p2']);
        self::assertSame(1.0, self::heights(self::edited(self::PAIR, $turned))['p2'], 'without a stated support it lands anew');
    }

    public function testACabinetLaidOnItsSideOrItsBackStaysInItsPlaceAndATiltedOneKeepsItsFoot(): void
    {
        $edited = static fn (array $turned): array => self::edited(self::PAIR, ['id' => 'p2', 'device' => 'cube', 'at' => [1.0, 0.0], 'on' => 'floor'] + $turned);
        foreach ([['roll_deg' => 90.0], ['pitch_deg' => -90.0], ['pitch_deg' => 90.0]] as $lying) {
            $laid = $edited($lying);
            $turned = self::edited($laid['rows'], ['yaw_deg' => 90.0, 'on' => 'floor'] + self::row($laid, 'p2'));
            $raised = self::edited($laid['rows'], ['roll_deg' => 0.0, 'pitch_deg' => 0.0, 'on' => 'floor'] + self::row($laid, 'p2'));

            foreach ([$laid, $turned, $raised] as $wall) {
                self::assertSame([], $wall['faults'], json_encode($lying));
                self::assertSame([2.0, 1.0], [$wall['totals']['width_m'], $wall['totals']['depth_m']], json_encode($lying));
            }
        }

        self::assertSame([1.0, 0.0], self::row($edited(['pitch_deg' => 10.0]), 'p2')['at']);
    }

    public function testWhatIsAboveIsLiftedByACabinetThatGetsTallerAndNotByOnePutOnTop(): void
    {
        // p6 stands 1.8 m high on the three beside and reaches 0.2 m above p2, which goes up by 0.4 m.
        $low = ['device' => 'low', 'at' => [1.0, 0.0]];
        $rows = [
            ['id' => 'p1', 'device' => 'low', 'at' => [0.0, 0.0]],
            ['id' => 'p2', 'device' => 'cube', 'at' => [0.0, 0.0], 'on' => 'p1'],
            ['id' => 'p3'] + $low,
            ['id' => 'p4', 'on' => 'p3'] + $low,
            ['id' => 'p5', 'on' => 'p4'] + $low,
            ['id' => 'p6', 'device' => 'cube', 'at' => [0.5, 0.0], 'on' => 'p5'],
            ['id' => 'p7', 'device' => 'cube', 'at' => [0.5, 0.0], 'on' => 'p6'],
        ];
        $beside = ['p3' => 0.0, 'p4' => 0.6, 'p5' => 1.2];

        $tipped = self::edited($rows, ['roll_deg' => 90.0, 'on' => 'floor'] + $rows[0]);
        self::assertEquals(['p1' => 0.0, 'p2' => 1.0, 'p6' => 2.0, 'p7' => 3.0] + $beside, self::heights($tipped));
        $twice = self::edited($tipped['rows'], ['roll_deg' => 180.0, 'on' => 'floor'] + self::row($tipped, 'p1'));
        self::assertEquals(['p1' => 0.0, 'p2' => 0.6, 'p6' => 1.8, 'p7' => 2.8] + $beside, self::heights($twice));
        self::assertSame([[], []], [$tipped['faults'], $twice['faults']]);

        $putOnTop = self::edited($rows, ['at' => [1.0, 0.0]] + $rows[0]);
        self::assertEquals(['p2' => 0.0, 'p6' => 1.8, 'p7' => 2.8, 'p1' => 3.8] + $beside, self::heights($putOnTop));

        // Its load goes along and pushes nothing up either, or the cabinet would end up on nothing.
        foreach ([0.4, 0.0] as $x) {
            $putOnTop = self::edited($rows, ['at' => [$x, 0.0]] + $rows[0]);
            self::assertEquals(['p6' => 1.8, 'p7' => 2.8, 'p1' => 3.8, 'p2' => 4.4] + $beside, self::heights($putOnTop));
        }

        // What floats beside a cabinet that goes up has lost its height.
        $floating = self::edited([...$rows, ['id' => 'p8', 'device' => 'cube', 'at' => [5.0, 0.0], 'on' => 'p6']], ['roll_deg' => 90.0, 'on' => 'floor'] + $rows[0]);
        self::assertEquals(['p1' => 0.0, 'p2' => 1.0, 'p6' => 2.0, 'p7' => 3.0, 'p8' => 0.0] + $beside, self::heights($floating));
    }

    public function testACabinetOverOpenAirKeepsItsHeightAndIsReportedAsFloating(): void
    {
        $wall = self::edited(self::BRIDGE, ['id' => 'p3', 'device' => 'cube', 'at' => [5.0, 0.0], 'on' => 'p1']);

        self::assertSame(1.0, self::heights($wall)['p3']);
        self::assertSame([['floating', ['p3']]], self::faults($wall));
    }

    public function testTwoCabinetsInOnePlaceAreReportedAsOverlapping(): void
    {
        $wall = self::edited(self::PAIR, ['device' => 'cube', 'at' => [1.5, 0.0], 'on' => 'floor']);

        self::assertSame([['interpenetration', ['p2', 'p3']]], self::faults($wall));
    }

    public function testATiltedCabinetOnTheFloorCanHangWhereItIs(): void
    {
        $row = ['id' => 'p1', 'device' => 'cube', 'at' => [0.0, 0.0], 'pitch_deg' => 10.0];
        $height = self::edited([], $row)['cabinets'][0]['position_m'][2];
        $wall = self::edited([$row], $row + ['fly' => ['height_m' => $height, 'id' => 'truss']]);

        self::assertEqualsWithDelta($height, self::row($wall, 'p1')['fly']['height_m'], 1e-6);
        self::assertSame($wall['rows'], self::edited($wall['rows'], $wall['rows'][0])['rows'], 'it goes no higher the next time');
    }

    public function testWhatHangsKeepsItsMiddleWhenItIsTippedOver(): void
    {
        // Its foot is 3 m high and it is 0.6 m tall, so its middle is 3.3 m high.
        $row = ['id' => 'p1', 'device' => 'low', 'at' => [0.0, 0.0], 'fly' => ['height_m' => 3.0, 'id' => 'truss']];
        $rows = [$row];
        foreach ([90.0, 180.0, 270.0, 0.0] as $roll) {
            $wall = self::edited($rows, ['roll_deg' => $roll] + $rows[0]);
            $box = $wall['cabinets'][0]['box'];
            self::assertEqualsWithDelta(6.6, $box['min'][2] + $box['max'][2], 1e-5, "rolled $roll");
            $rows = $wall['rows'];
        }
        self::assertEquals([$row], $rows);

        // Close to the floor it is lifted as far as it needs, and no further.
        $rows = [['fly' => ['height_m' => 0.05, 'id' => 'truss']] + $row];
        $lowest = [];
        foreach ([90.0, 180.0, 270.0, 0.0] as $roll) {
            $wall = self::edited($rows, ['roll_deg' => $roll] + $rows[0]);
            $lowest[] = round($wall['cabinets'][0]['box']['min'][2], 4);
            $rows = $wall['rows'];
        }
        self::assertSame([0.0, 0.2, 0.0, 0.2], $lowest);

        // Lying, it still goes to the height that somebody gives it.
        $lying = self::edited([$row], ['roll_deg' => 90.0] + $row)['rows'];
        foreach ([4.0, 1.5] as $height) {
            $raised = self::edited($lying, ['fly' => ['height_m' => $height, 'id' => 'truss']] + $lying[0]);
            self::assertSame($height, self::row($raised, 'p1')['fly']['height_m']);
            self::assertSame($lying[0]['at'], self::row($raised, 'p1')['at']);
        }

        // A tilt that somebody types turns it about its foot, as a scene file does.
        $tilted = self::edited([$row], ['pitch_deg' => 10.0] + $row);
        self::assertSame(3.0, self::row($tilted, 'p1')['fly']['height_m']);
    }

    public function testATrussOnTwoStandsHangsAtTheirHeadsAndCarriesNothing(): void
    {
        $stands = [
            ['id' => 'p1', 'device' => 'tower', 'at' => [-2.0, 0.0], 'extend_to_m' => 3.0],
            ['id' => 'p2', 'device' => 'tower', 'at' => [2.0, 0.0], 'extend_to_m' => 3.0],
        ];
        $goal = self::edited($stands, ['device' => 'truss', 'at' => [0.0, 0.0]]);

        self::assertSame(['height_m' => 3.0, 'id' => 'truss'], self::row($goal, 'p3')['fly']);
        self::assertSame([], $goal['faults']);
        self::assertSame(0.0, self::heights(self::edited($goal['rows'], ['device' => 'cube', 'at' => [0.0, 0.0]]))['p4']);
    }

    public function testATrussThatWasTakenDownLiesOnTheStandsAndCarries(): void
    {
        $stands = [
            ['id' => 'p1', 'device' => 'tower', 'at' => [-2.0, 0.0], 'extend_to_m' => 3.0],
            ['id' => 'p2', 'device' => 'tower', 'at' => [2.0, 0.0], 'extend_to_m' => 3.0],
        ];
        $truss = ['id' => 'p3', 'device' => 'truss', 'at' => [0.0, 0.0]];
        $wall = self::edited($stands, $truss);
        foreach ([$truss, ['device' => 'cube', 'at' => [0.0, 0.0]], ['yaw_deg' => 180.0, 'on' => 'p1'] + $truss, ['at' => [0.1, 0.0]] + $truss] as $change) {
            $wall = self::edited($wall['rows'], $change);
            self::assertSame(['p1', null], [self::row($wall, 'p3')['on'] ?? null, self::row($wall, 'p3')['fly'] ?? null]);
        }
        self::assertSame(3.3, self::heights($wall)['p4']);

        $wall = self::edited(self::edited($wall['rows'], ['at' => [0.0, 9.0]] + $truss)['rows'], $truss);
        self::assertSame(3.0, self::row($wall, 'p3')['fly']['height_m']);
    }

    public function testARolledTrussKeepsItsLowestEdgeAtTheHead(): void
    {
        $stand = ['id' => 'p9', 'device' => 'tower', 'at' => [0.0, 0.0], 'extend_to_m' => 3.0];
        $wall = self::edited([$stand], ['device' => 'truss', 'at' => [0.0, 0.0], 'roll_deg' => 90.0]);

        self::assertSame(3.0, self::heights($wall)['p2']);
        self::assertSame(3.0, self::heights(self::edited($wall['rows'], ['extend_to_m' => 2.0] + $stand))['p2']);
    }

    public function testRemovingTheHeightReferenceOfAFloatingStackLandsIt(): void
    {
        $rows = [
            ['id' => 'p8', 'device' => 'cube', 'at' => [0.0, 0.0]],
            ['id' => 'p6', 'device' => 'cube', 'at' => [4.0, 0.0], 'on' => 'p8'],
            ['id' => 'p1', 'device' => 'cube', 'at' => [4.0, 0.0], 'on' => 'p6'],
        ];

        self::assertSame(['p6' => 0.0, 'p1' => 1.0], self::heights(self::edited($rows, ['id' => 'p8', 'remove' => true])));
    }

    /** @param array<string, mixed> $change */
    #[DataProvider('impossibleEdits')]
    public function testAnImpossibleEditIsRefused(array $change, string $reason): void
    {
        $this->expectException(InvalidSpecException::class);
        $this->expectExceptionMessage($reason);

        self::edited(self::BRIDGE, $change);
    }

    /** @return iterable<string, array{array<string, mixed>, string}> */
    public static function impossibleEdits(): iterable
    {
        yield 'on its own load' => [['id' => 'p1', 'device' => 'cube', 'at' => [0.0, 0.0], 'on' => 'p3'], "cannot stand on 'p3'"];
        yield 'an unknown device' => [['device' => 'nothing', 'at' => [0.0, 0.0]], 'nothing'];
        yield 'a tower past its height' => [['device' => 'tower', 'at' => [0.0, 0.0], 'extend_to_m' => 9.0], 'extend_to_m 9.000'];
        yield 'below the floor' => [['device' => 'cube', 'at' => [0.0, 0.0], 'fly' => ['height_m' => -1.0]], 'below the floor'];
    }

    public function testAnOpenedRigComesAsSingleCabinetsLowestFirst(): void
    {
        $wall = self::builder()->answer(['action' => 'open', 'text' => Yaml::dump([
            'id' => 'a-rig',
            'name' => 'A rig',
            'placements' => [['id' => 'block', 'device' => 'cube', 'at' => [0.0, 0.0], 'lattice' => ['count' => [2, 1, 2]]]],
        ])]);

        self::assertSame('A rig', $wall['name']);
        self::assertSame(['p1' => 0.0, 'p2' => 0.0, 'p3' => 1.0, 'p4' => 1.0], self::heights($wall));
    }

    public function testSpeakersAreArrangedInEveryShapeThatFitsTheStageAndEachWallOnce(): void
    {
        $wide = self::arranged(['sub-cube' => 6, 'cube' => 2], 4.5, 3.0, 1);
        $narrow = self::arranged(['sub-cube' => 6, 'cube' => 2], 3.2, 3.0, 1);

        self::assertSame(['Pyramid wall', 'Mixed wall'], array_column($wide, 'name'));
        self::assertSame(['Pyramid wall'], array_column($narrow, 'name'));
        self::assertSame([8, 8], array_map(static fn (array $wall): int => count($wall['rows']), $wide));
        self::assertSame([[], []], array_column($wide, 'faults'));
        self::assertSame([3.0, 3.0], array_map(static fn (array $wall): float => $wall['totals']['height_m'], $wide));
    }

    public function testStacksShareTheSpeakersAndKeepAirBetweenThem(): void
    {
        [$wall] = self::arranged(['sub-cube' => 7, 'cube' => 3], 9.0, 4.0, 2);
        $left = array_filter($wall['cabinets'], static fn (array $cabinet): bool => $cabinet['box']['max'][0] <= -0.25);
        $right = array_filter($wall['cabinets'], static fn (array $cabinet): bool => $cabinet['box']['min'][0] >= 0.25);

        self::assertSame([4, 6], [count($left), count($right)]);
    }

    /** @param array<string, int> $speakers */
    #[DataProvider('impossibleStages')]
    public function testAnImpossibleStageIsRefused(array $speakers, int $stacks, string $reason): void
    {
        $this->expectException(InvalidSpecException::class);
        $this->expectExceptionMessage($reason);

        self::arranged($speakers, 2.5, 1.5, $stacks);
    }

    /** @return iterable<string, array{array<string, int>, int, string}> */
    public static function impossibleStages(): iterable
    {
        yield 'too many speakers' => [['sub-cube' => 3], 1, 'do not fit on 2.5 × 1.5 m'];
        yield 'fewer speakers than stacks' => [['sub-cube' => 1], 2, 'would stay empty'];
        yield 'no speaker' => [[], 1, 'would stay empty'];
    }

    public function testAWallThatSomebodyElseSentIsSolvedAsItIs(): void
    {
        $mine = self::edited(self::BRIDGE, ['id' => 'p2', 'device' => 'cube', 'at' => [1.0, 0.2]]);
        $theirs = self::builder()->answer(['action' => 'solve', 'rows' => $mine['rows']]);

        self::assertSame($mine['rows'], $theirs['rows']);
        self::assertSame(self::heights($mine), self::heights($theirs));
        self::assertSame([], self::builder()->answer(['action' => 'solve', 'rows' => []])['rows']);
    }

    public function testAWrittenFileBuildsTheSameWall(): void
    {
        $rows = [...self::BRIDGE, ['id' => 'p4', 'device' => 'cube', 'at' => [0.123456, 3.0], 'fly' => ['height_m' => 2.5, 'id' => 'bar'], 'yaw_deg' => 12.345678, 'pitch_deg' => 5.0]];
        $file = self::builder()->answer(['action' => 'write', 'rows' => $rows, 'name' => ' ']);
        $wall = self::builder()->answer(['action' => 'open', 'text' => $file['text']]);

        self::assertMatchesRegularExpression('/^wall-[0-9a-f]{12}\.yaml$/', $file['file']);
        self::assertSame($wall['name'].'.yaml', $file['file'], 'an unnamed wall is called after its file');
        self::assertSame($rows, $wall['rows']);
    }

    public function testTextThatIsNoSceneIsRefused(): void
    {
        $this->expectExceptionMessage('this is not a scene file');

        self::builder()->answer(['action' => 'open', 'text' => 'nonsense']);
    }

    /** Every device of the library can stand alone, so nothing the page lists ends in an error. */
    public function testEveryListedDeviceCanBePlaced(): void
    {
        $specs = (new \App\Spec\SpecLoader(dirname(__DIR__, 2).'/specs'))->loadAll()['specs'];
        $builder = new Builder(array_column($specs, null, 'id'));
        $listed = $builder->answer(['action' => 'devices'])['devices'];

        self::assertCount(count($specs), $listed);
        foreach ($listed as $device) {
            $wall = $builder->answer(['action' => 'edit', 'rows' => [], 'change' => ['id' => 'p1', 'device' => $device['id'], 'at' => [0.0, 0.0]]]);
            self::assertSame([], $wall['faults'], $device['id']);
            self::assertEqualsWithDelta($device['size_m'][2], $wall['totals']['height_m'], 1e-3, $device['id']);
        }
    }

    private static function builder(): Builder
    {
        $size = static fn (float $width, float $height): array => ['dimensions_m' => ['width' => $width, 'height' => $height, 'depth' => 1.0]];

        return new Builder([
            'cube' => SpecFactory::spec(['id' => 'cube', 'geometry' => $size(1.0, 1.0)]),
            'low' => SpecFactory::spec(['id' => 'low', 'geometry' => $size(1.0, 0.6)]),
            // No other test may use this ID with another size, because RolledBox keeps a size by its ID.
            'sub-cube' => SpecFactory::spec(['id' => 'sub-cube', 'subtype' => 'sub', 'geometry' => $size(1.0, 1.0)]),
            'truss' => SpecFactory::spec(['id' => 'truss', 'category' => 'truss', 'subtype' => 'straight', 'geometry' => $size(5.0, 0.3)]),
            'tower' => SpecFactory::spec(['id' => 'tower', 'category' => 'truss', 'subtype' => 'tower', 'geometry' => $size(0.5, 4.0)]),
        ]);
    }

    /**
     * @param array<string, int> $speakers
     *
     * @return list<array<string, mixed>>
     */
    private static function arranged(array $speakers, float $width, float $height, int $stacks): array
    {
        return self::builder()->answer([
            'action' => 'arrange',
            'speakers' => $speakers,
            'stage' => ['width_m' => $width, 'height_m' => $height, 'stacks' => $stacks],
        ])['walls'];
    }

    /**
     * @param list<array<string, mixed>> $rows
     * @param array<string, mixed> $change
     *
     * @return array<string, mixed>
     */
    private static function edited(array $rows, array $change): array
    {
        // A new cabinet gets the next number, as on the page.
        return self::builder()->answer(['action' => 'edit', 'rows' => $rows, 'change' => $change + ['id' => 'p'.(count($rows) + 1)]]);
    }

    /**
     * @param array<string, mixed> $wall
     *
     * @return array<string, float> the lowest point of each cabinet by its id
     */
    private static function heights(array $wall): array
    {
        return array_map(static fn (array $cabinet): float => round($cabinet['box']['min'][2], 6), array_column($wall['cabinets'], null, 'id'));
    }

    /**
     * @param array<string, mixed> $wall
     *
     * @return array<string, mixed>
     */
    private static function row(array $wall, string $id): array
    {
        return array_column($wall['rows'], null, 'id')[$id];
    }

    /**
     * @param array<string, mixed> $wall
     *
     * @return list<array{string, list<string>}>
     */
    private static function faults(array $wall): array
    {
        return array_map(static fn (array $fault): array => [$fault['kind'], $fault['placements']], $wall['faults']);
    }
}
