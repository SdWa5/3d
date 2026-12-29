<?php

declare(strict_types=1);

namespace App\Tests\Command;

use App\Command\PublishedBuildCommand;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Console\Application;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Tester\CommandTester;

/**
 * Runs against the real packages, with stand-ins for the commands that start Blender.
 */
final class PublishedBuildCommandTest extends TestCase
{
    /** A page shows its pictures by name, so a package holds exactly the ones this command draws. */
    public function testEveryPackageHoldsThePicturesTheCommandDraws(): void
    {
        $packages = PublishedBuildCommand::packages(self::root());
        self::assertContains('achenbach-18', $packages);

        foreach ($packages as $id) {
            $folder = self::root().'/published/'.$id;
            $held = array_map(
                static fn (string $file): string => basename($file, '.png'),
                glob($folder.'/preview-*.png') ?: [],
            );
            $drawn = array_keys(PublishedBuildCommand::pictures(is_file("{$folder}/{$id}-grille.glb")));
            self::assertEqualsCanonicalizing($drawn, $held, $id);
        }
    }

    public function testAViewWithTheGrilleIsDrawnOnlyWhereThereIsOne(): void
    {
        $pictures = PublishedBuildCommand::pictures(true);

        self::assertSame(
            ['preview-closed', 'preview-closed-light', 'preview-grille', 'preview-grille-light', 'preview-scale', 'preview-scale-light'],
            array_keys($pictures),
        );
        self::assertArrayNotHasKey('--grilles', $pictures['preview-closed-light']);
        self::assertTrue($pictures['preview-grille-light']['--grilles']);
        self::assertSame('studio-light', $pictures['preview-grille-light']['--lighting']);
        self::assertCount(4, PublishedBuildCommand::pictures(false));
    }

    /** The first picture of a page also stands on its card, so the banana gets a picture of its own. */
    public function testOnlyThePictureForScaleCarriesTheBanana(): void
    {
        $withBanana = array_filter(PublishedBuildCommand::pictures(true), static fn (array $options): bool => isset($options['--for-scale']));

        self::assertSame(['preview-scale', 'preview-scale-light'], array_keys($withBanana));
    }

    #[DataProvider('refusals')]
    public function testItRefusesWhatHasNoPackage(string $id, string $reason): void
    {
        $tester = $this->tester(static fn (): int => self::fail('nothing may be built'));

        self::assertSame(Command::FAILURE, $tester->execute(['id' => [$id]]));
        self::assertStringContainsString($reason, $tester->getDisplay());
    }

    /**
     * @return iterable<string, array{string, string}>
     */
    public static function refusals(): iterable
    {
        yield 'no such device' => ['no-such-speaker', "No spec has the id 'no-such-speaker'"];
        yield 'a device without a page' => ['nuke', 'published/nuke/ does not exist'];
    }

    public function testAStepThatFailsEndsItAndLeavesNoSceneBehind(): void
    {
        $scene = self::root().'/scenes/preview-self-built-top-2x12.yaml';
        $written = null;
        $tester = $this->tester(static function () use ($scene, &$written): int {
            $written = (string) file_get_contents($scene);

            return Command::FAILURE;
        });

        self::assertSame(Command::FAILURE, $tester->execute(['id' => ['self-built-top-2x12']]));
        self::assertStringContainsString('device: self-built-top-2x12', (string) $written);
        self::assertStringNotContainsString('for_scale', (string) $written);
        self::assertFileDoesNotExist($scene);
    }

    /**
     * The command in an application whose models are always current, and whose `scene:build` is `$buildScene`.
     */
    private function tester(\Closure $buildScene): CommandTester
    {
        $models = new Command('models:build');
        $models
            ->addOption('id', null, InputOption::VALUE_REQUIRED | InputOption::VALUE_IS_ARRAY)
            ->setCode(static fn (): int => Command::SUCCESS);
        $scene = new Command('scene:build');
        $scene->addArgument('scene')->addOption('force')->setCode($buildScene);

        $application = new Application();
        $application->addCommands([new PublishedBuildCommand(), $models, $scene]);

        return new CommandTester($application->find('published:build'));
    }

    private static function root(): string
    {
        return dirname(__DIR__, 2);
    }
}
