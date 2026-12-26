<?php

declare(strict_types=1);

namespace App\Tests\Command;

use App\Command\SceneFlyThroughCommand;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Tester\CommandTester;

/**
 * Runs against a real scene. `--dry-run` writes the plan and needs no Blender.
 */
final class SceneFlyThroughCommandTest extends TestCase
{
    public function testTheVideoTakesTheGrillesAskedFor(): void
    {
        self::assertSame([], $this->plan([])['grilles']);
        self::assertNotSame([], $this->plan(['--grilles' => true])['grilles']);
    }

    /**
     * @param array<string, bool> $options
     *
     * @return array<string, mixed>
     */
    private function plan(array $options): array
    {
        $tester = new CommandTester(new SceneFlyThroughCommand());
        $exit = $tester->execute(['scene' => 'fav-ours-flipped', '--dry-run' => true] + $options);
        self::assertSame(Command::SUCCESS, $exit, $tester->getDisplay());
        $plan = dirname(__DIR__, 2).'/build/plans/_solo/fav-ours-flipped-fly-through.json';

        return json_decode((string) file_get_contents($plan), true, flags: \JSON_THROW_ON_ERROR);
    }
}
