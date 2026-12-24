<?php

declare(strict_types=1);

namespace App\Tests\Scene;

use App\Scene\PlacedDevice;
use App\Scene\SceneCompiler;
use App\Scene\SceneReport;
use App\Scene\SceneSpec;
use App\Scene\StandIns;
use App\Spec\DeviceSpec;
use App\Tests\Support\SpecFactory;
use PHPUnit\Framework\TestCase;

/**
 * A scene that asks for three tops of one kind when there are two and a self-built one that stands in for the third.
 */
final class StandInsTest extends TestCase
{
    public function testAStandInCountsWithTheDeviceItStandsInFor(): void
    {
        $devices = self::devices();

        self::assertSame(3, StandIns::units($devices['top'], $devices));
        self::assertSame(1, StandIns::units($devices['own'], $devices), 'under its own name there is only the one');
        self::assertSame(4, StandIns::units($devices['sub'], $devices));
    }

    public function testASweepDealsBothKindsAsOneDevice(): void
    {
        $pooled = StandIns::pooled(self::devices());

        self::assertSame(['sub', 'top'], array_keys($pooled));
        self::assertSame(3, $pooled['top']->quantity);
        self::assertSame(4, $pooled['sub']->quantity);
    }

    public function testTheMiddleOneOfThreeIsTheStandIn(): void
    {
        $placed = $this->compile([
            ['id' => 'row', 'device' => 'top', 'at' => [0.0, 0.0], 'row' => ['count' => 3, 'gap_m' => 0.1]],
        ]);

        self::assertSame(['top', 'own', 'top'], self::deviceIds($placed));
        self::assertEqualsWithDelta(0.0, $placed[1]->position[0], 1e-9);
        self::assertSame([], (new SceneReport())->summarise($placed)['over_inventory']);
    }

    /** The combined rig of three systems places its centre top first, which put the stand-in at the row's end. */
    public function testTheMiddleIsReadAcrossTheStageAndNotOffThePlacementOrder(): void
    {
        $placed = $this->compile([
            ['id' => 'centre', 'device' => 'top', 'at' => [0.0, 0.0]],
            ['id' => 'left', 'device' => 'top', 'at' => [-1.0, 0.0]],
            ['id' => 'right', 'device' => 'top', 'at' => [1.0, 0.0]],
        ]);

        self::assertSame(['own', 'top', 'top'], self::deviceIds($placed));
    }

    public function testAsManyAsExistNeedNoStandIn(): void
    {
        $placed = $this->compile([
            ['id' => 'left', 'device' => 'top', 'at' => [-1.0, 0.0]],
            ['id' => 'right', 'device' => 'top', 'at' => [1.0, 0.0]],
        ]);

        self::assertSame(['top', 'top'], self::deviceIds($placed));
    }

    /** One stand-in fills one place, and the fifth top of a scene is still a cabinet nobody has. */
    public function testUnitsPastBothKindsStayOverTheInventory(): void
    {
        $placed = $this->compile([
            ['id' => 'row', 'device' => 'top', 'at' => [0.0, 0.0], 'row' => ['count' => 5, 'gap_m' => 0.1]],
        ]);

        self::assertSame(['top', 'top', 'own', 'top', 'top'], self::deviceIds($placed));
        self::assertSame(['top' => ['used' => 4, 'owned' => 2]], (new SceneReport())->summarise($placed)['over_inventory']);
    }

    /** The stand-in has no fly points, so the one on the ground takes it and a hang of three would stay as it is. */
    public function testAFlownUnitIsNotReplacedByOneThatMayNotFly(): void
    {
        $hang = ['id' => 'hang', 'device' => 'top', 'at' => [0.0, 0.0], 'fly' => ['height_m' => 6.0]];

        $mixed = $this->compile([
            [...$hang, 'line_array' => ['count' => 2, 'splay_deg' => 0.0]],
            ['id' => 'ground', 'device' => 'top', 'at' => [3.0, 0.0]],
        ]);
        self::assertSame(['top', 'top', 'own'], self::deviceIds($mixed));

        $flown = $this->compile([[...$hang, 'line_array' => ['count' => 3, 'splay_deg' => 0.0]]]);
        self::assertSame(['top', 'top', 'top'], self::deviceIds($flown));
    }

    public function testAStandInTheScenePlacesItselfIsNotUsedTwice(): void
    {
        $placed = $this->compile([
            ['id' => 'row', 'device' => 'top', 'at' => [0.0, 0.0], 'row' => ['count' => 3, 'gap_m' => 0.1]],
            ['id' => 'aside', 'device' => 'own', 'at' => [3.0, 0.0]],
        ]);

        self::assertSame(['top', 'top', 'top', 'own'], self::deviceIds($placed));
    }

    /** A stack without a stated count deals everything there is, which is both kinds. */
    public function testAStackDealsBothKindsUnderTheOneName(): void
    {
        $placed = $this->compile([
            ['id' => 'rig', 'at' => [0.0, 0.0], 'stack' => [
                'from' => ['sub', 'top'], 'max_width_m' => 3.0, 'interface_height_m' => 0.0,
            ]],
        ]);

        self::assertSame(['own' => 1, 'sub' => 4, 'top' => 2], self::counts($placed));
    }

    public function testTheStandInKeepsThePlaceItTakes(): void
    {
        $devices = self::devices();
        $row = [['id' => 'row', 'device' => 'top', 'at' => [0.0, 1.0], 'yaw_deg' => 15.0,
            'row' => ['count' => 3, 'gap_m' => 0.1]]];

        $withStandIn = $this->compile($row)[1];
        $without = $this->compile($row, [...$devices, 'top' => $devices['top']->withQuantity(3)])[1];

        self::assertSame('own', $withStandIn->device->id);
        self::assertSame('top', $without->device->id);
        self::assertSame($without->placementId, $withStandIn->placementId);
        self::assertSame($without->position, $withStandIn->position);
        self::assertSame($without->yawDeg(), $withStandIn->yawDeg());
    }

    /**
     * Two of a flyable tapered top, one self-built that stands in for it and may not fly, and four subs.
     *
     * @return array<string, DeviceSpec>
     */
    private static function devices(): array
    {
        $box = ['dimensions_m' => ['width' => 0.5, 'height' => 0.9, 'depth' => 0.5]];

        return [
            'own' => SpecFactory::spec(['id' => 'own', 'quantity' => 1, 'geometry' => $box, 'stands_in_for' => 'top']),
            'sub' => SpecFactory::spec(['id' => 'sub', 'subtype' => 'sub', 'quantity' => 4]),
            'top' => SpecFactory::spec(['id' => 'top', 'quantity' => 2, 'geometry' => $box, 'rigging' => [
                'flyable' => true,
                'points' => [['id' => 'top-left', 'position_m' => [-0.185, -0.1, 0.9]]],
            ]]),
        ];
    }

    /**
     * @param list<array<string, mixed>> $placements
     * @param array<string, DeviceSpec>|null $devices
     *
     * @return list<PlacedDevice>
     */
    private function compile(array $placements, ?array $devices = null): array
    {
        $scene = SceneSpec::fromArray(['id' => 'rig', 'name' => 'Rig', 'placements' => $placements], '/scenes/rig.yaml');
        $result = (new SceneCompiler($devices ?? self::devices()))->compile($scene);

        self::assertSame([], array_map(static fn ($violation): string => $violation->message, $result['violations']));

        return $result['placed'];
    }

    /**
     * @param list<PlacedDevice> $placed
     *
     * @return list<string>
     */
    private static function deviceIds(array $placed): array
    {
        return array_map(static fn (PlacedDevice $entry): string => $entry->device->id, $placed);
    }

    /**
     * @param list<PlacedDevice> $placed
     *
     * @return array<string, int>
     */
    private static function counts(array $placed): array
    {
        $counts = array_count_values(self::deviceIds($placed));
        ksort($counts);

        return $counts;
    }
}
