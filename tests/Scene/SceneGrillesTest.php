<?php

declare(strict_types=1);

namespace App\Tests\Scene;

use App\Scene\PlacedDevice;
use App\Scene\SceneCompiler;
use App\Scene\SceneSpec;
use App\Spec\InvalidSpecException;
use App\Spec\Violation;
use App\Tests\Support\SpecFactory;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * Which speakers of a scene have their grille on: none, unless the scene or the placement says so.
 */
final class SceneGrillesTest extends TestCase
{
    private const ROW = [
        ['id' => 'left', 'device' => 'sub', 'at' => [0.0, 0.0]],
        ['id' => 'right', 'device' => 'sub', 'at' => [2.0, 0.0]],
    ];

    public function testEverySpeakerStandsOpenUnlessAsked(): void
    {
        self::assertSame(['left' => false, 'right' => false], $this->grilles(self::ROW));
    }

    public function testASceneSpeaksForEverySpeakerAndAPlacementMayDisagree(): void
    {
        [$left, $right] = self::ROW;

        self::assertSame(['left' => true, 'right' => true], $this->grilles(self::ROW, ['grilles' => true]));
        self::assertSame(
            ['left' => true, 'right' => false],
            $this->grilles([$left, $right + ['grille' => false]], ['grilles' => true]),
        );
        self::assertSame(['left' => true, 'right' => false], $this->grilles([$left + ['grille' => true], $right]));
    }

    /** A placement is copied on its way: into the tiers of a stack, for a focus of its own and onto a stack's front. */
    public function testAPlacementSpeaksForEveryCabinetItBecomes(): void
    {
        $grilles = $this->grilles([
            [
                'id' => 'wall',
                'at' => [0.0, 0.0],
                'aim' => 'far',
                'focus' => ['far' => ['distance_m' => 10.0, 'height_m' => 1.8]],
                'grille' => true,
                'stack' => [
                    'from' => [['device' => 'sub', 'count' => 2], ['device' => 'top', 'count' => 2]],
                    'max_width_m' => 1.25,
                    'interface_height_m' => 0.0,
                ],
            ],
            ['id' => 'guest', 'device' => 'top', 'on' => 'wall', 'grille' => true],
            ['id' => 'row', 'device' => 'sub', 'at' => [5.0, 0.0], 'repeat' => ['count' => 3, 'step' => [1.0, 0.0, 0.0]]],
        ]);

        $open = array_keys($grilles, false, true);
        self::assertSame(['row-1', 'row-2', 'row-3'], $open);
        self::assertCount(8, $grilles);
    }

    /**
     * @param array<string, mixed> $scene
     */
    #[DataProvider('vagueAnswers')]
    public function testAGrilleIsOnOrOff(array $scene, string $expected): void
    {
        $this->expectException(InvalidSpecException::class);
        $this->expectExceptionMessage($expected);

        $this->grilles($scene['placements'] ?? self::ROW, $scene);
    }

    /**
     * @return iterable<string, array{array<string, mixed>, string}>
     */
    public static function vagueAnswers(): iterable
    {
        yield 'of a scene' => [['grilles' => 'subs'], 'grilles'];
        yield 'of a placement' => [['placements' => [self::ROW[0] + ['grille' => 'front']]], 'grille'];
    }

    /**
     * @param list<array<string, mixed>> $placements
     * @param array<string, mixed> $keys further keys of the scene
     *
     * @return array<string, bool> whether the grille is on, by placement id
     */
    private function grilles(array $placements, array $keys = []): array
    {
        $devices = [
            'sub' => SpecFactory::spec([
                'id' => 'sub',
                'subtype' => 'sub',
                'geometry' => ['dimensions_m' => ['width' => 0.6, 'height' => 0.6, 'depth' => 1.0]],
                'physical' => ['weight_kg' => 80.0],
            ]),
            'top' => SpecFactory::spec([
                'id' => 'top',
                'geometry' => ['dimensions_m' => ['width' => 0.5, 'height' => 0.9, 'depth' => 0.5]],
                'physical' => ['weight_kg' => 30.0],
            ]),
        ];
        $scene = SceneSpec::fromArray(
            $keys + ['id' => 'test', 'name' => 'Test scene', 'placements' => $placements],
            '/scenes/test.yaml',
        );
        ['placed' => $placed, 'violations' => $violations] = (new SceneCompiler($devices))->compile($scene);

        self::assertSame([], Violation::errorsIn($violations));

        return array_combine(
            array_map(static fn (PlacedDevice $entry): string => $entry->placementId, $placed),
            array_map(static fn (PlacedDevice $entry): bool => $entry->grille, $placed),
        );
    }
}
