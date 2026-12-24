<?php

declare(strict_types=1);

namespace App\Tests\Spec;

use App\Spec\BaffleFlange;
use App\Spec\DeviceSpec;
use App\Spec\InvalidSpecException;
use App\Spec\SpecValidator;
use App\Spec\Violation;
use App\Tests\Support\SpecFactory;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * The flange of a bought horn or driver, which is the one part that may stand in front of the baffle.
 *
 * The factory cabinet is 0.8 x 0.6 x 0.45 m, and here its baffle sits 50 mm behind its front.
 */
final class BaffleFlangeTest extends TestCase
{
    private const FLANGE = ['size_m' => [0.38, 0.30], 'radius_m' => 0.07, 'proud_m' => 0.014, 'screws_m' => [[0.10, 0.14]]];

    private const HORN = ['id' => 'horn', 'kind' => 'horn', 'at_m' => [0.0, 0.1], 'mouth_m' => [0.36, 0.28], 'throat_in' => 1.4, 'depth_m' => 0.24];

    private const CONE = ['id' => 'woofer', 'kind' => 'cone', 'at_m' => [0.0, -0.1], 'diameter_in' => 12, 'depth_m' => 0.05];

    public function testAHornAndAConeMayBothCarryOne(): void
    {
        $round = ['size_m' => [0.33, 0.33], 'radius_m' => 0.165, 'proud_m' => 0.05];
        $spec = self::spec([[...self::HORN, 'flange' => self::FLANGE], [...self::CONE, 'flange' => $round]]);

        self::assertSame([], self::messages($spec));
        self::assertSame([], $spec->layout?->feature('woofer')?->flange?->screws(), 'a flange may leave its screws out');
    }

    public function testAStatedScrewStandsInAllFourQuartersAndTwiceOnAnAxis(): void
    {
        $flange = new BaffleFlange([0.38, 0.30], 0.07, 0.014, [[0.10, 0.14], [0.17, 0.0]]);

        self::assertEquals(
            [[0.10, 0.14], [-0.10, 0.14], [0.10, -0.14], [-0.10, -0.14], [0.17, 0.0], [-0.17, 0.0]],
            $flange->screws(),
        );
    }

    public function testThePlanCarriesEveryScrewAndNothingOnAPartWithoutAFlange(): void
    {
        $layout = self::spec([[...self::HORN, 'flange' => self::FLANGE], self::CONE])->layout;

        $flange = $layout?->feature('horn')?->toArray()['flange'];
        self::assertSame([0.38, 0.30], $flange['size_m'] ?? null);
        self::assertSame(0.07, $flange['radius_m'] ?? null);
        self::assertSame(0.014, $flange['proud_m'] ?? null);
        self::assertCount(4, $flange['screws_m'] ?? []);
        self::assertNull($layout?->feature('woofer')?->toArray()['flange']);
    }

    public function testAMisspelledFieldIsRefused(): void
    {
        $this->expectException(InvalidSpecException::class);
        $this->expectExceptionMessage("flange: unknown key 'radius'");

        self::spec([[...self::HORN, 'flange' => ['size_m' => [0.38, 0.30], 'radius' => 0.07, 'proud_m' => 0.014]]]);
    }

    public function testASizeNeedsBothItsNumbers(): void
    {
        $this->expectException(InvalidSpecException::class);
        $this->expectExceptionMessage('flange.size_m: expected [width, height]');

        self::spec([[...self::HORN, 'flange' => [...self::FLANGE, 'size_m' => [0.38]]]]);
    }

    /**
     * @param list<array<string, mixed>> $features
     */
    #[DataProvider('rejectionCases')]
    public function testRejects(array $features, string $expected, bool $generated = false): void
    {
        $messages = self::messages(self::spec($features, $generated));

        self::assertNotEmpty(array_filter($messages, static fn (string $message): bool => str_contains($message, $expected)), implode("\n", $messages));
    }

    /**
     * @return iterable<string, array{0: list<array<string, mixed>>, 1: string, 2?: bool}>
     */
    public static function rejectionCases(): iterable
    {
        yield 'a flange on a cell' => [
            [['id' => 'slot', 'kind' => 'cell', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.3, 0.2], 'depth_m' => 0.2, 'flange' => self::FLANGE]],
            'flange only applies to a horn or a cone on the baffle',
        ];
        yield 'a flange on a horn inside another' => [
            [self::HORN, ['id' => 'hf', 'kind' => 'horn', 'inside' => 'horn', 'mouth_m' => [0.1, 0.05], 'throat_in' => 1.0, 'depth_m' => 0.05,
                'flange' => self::FLANGE]],
            "'hf': flange only applies to a horn or a cone on the baffle",
        ];
        yield 'a flange on a generated cabinet' => [
            [[...self::HORN, 'flange' => self::FLANGE]],
            'flange needs a mesh_override',
            true,
        ];
        yield 'a flange smaller than its opening' => [
            [[...self::HORN, 'flange' => [...self::FLANGE, 'size_m' => [0.38, 0.27], 'screws_m' => []]]],
            'flange.size_m (0.38 x 0.27 m) must cover its opening (0.36 x 0.28 m)',
        ];
        yield 'corners rounder than the flange' => [
            [[...self::HORN, 'flange' => [...self::FLANGE, 'radius_m' => 0.16]]],
            'flange.radius_m must be above 0 and at most half its shorter side, got 0.16',
        ];
        yield 'a flange that stands out of the cabinet' => [
            [[...self::HORN, 'flange' => [...self::FLANGE, 'proud_m' => 0.051]]],
            "flange.proud_m must be above 0 and at most the layout's inset_m of 0.05 m, or it stands out of the cabinet, got 0.051",
        ];
        yield 'a screw beside the flange' => [
            [[...self::HORN, 'flange' => [...self::FLANGE, 'screws_m' => [[0.10, 0.16]]]]],
            'flange.screws_m [0.1, 0.16] lies outside the flange',
        ];
        yield 'a flange past the side of the baffle where the opening alone still fits' => [
            [[...self::HORN, 'at_m' => [0.215, 0.1], 'flange' => self::FLANGE]],
            "'horn': reaches past the baffle on x — 0.215 +/- 0.19 exceeds +/-0.4",
        ];
    }

    /**
     * @param list<array<string, mixed>> $features
     */
    private static function spec(array $features, bool $generated = false): DeviceSpec
    {
        $layout = ['provenance' => 'estimated', 'inset_m' => $generated ? 0.0 : 0.05, 'features' => $features];
        $overrides = ['audio' => ['drivers' => SpecFactory::specArray()['audio']['drivers'], 'layout' => $layout]];

        return SpecFactory::spec($generated ? $overrides : [...$overrides, 'mesh_override' => ['path' => 'meshes/x.obj']]);
    }

    /**
     * The errors alone, because the mesh named here exists in no checkout and warns.
     *
     * @return list<string>
     */
    private static function messages(DeviceSpec $spec): array
    {
        $violations = (new SpecValidator('/project'))->validate([$spec]);

        return array_map(static fn (Violation $violation): string => $violation->message, Violation::errorsIn($violations));
    }
}
