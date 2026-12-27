<?php

declare(strict_types=1);

namespace App\Tests\Catalog;

use App\Catalog\CatalogRenderer;
use App\Command\LoadPlanCommand;
use App\Command\ScenePackCommand;
use App\Spec\DeviceSpec;
use App\Spec\SpecLoader;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Tester\CommandTester;

/**
 * The pages quote today's library.
 *
 * One changed weight moves the catalog, the totals, the load plan and the packed convoy, and nothing else notices when
 * a page keeps the old figure.
 */
final class DocumentedFiguresTest extends TestCase
{
    private const OURS = ['sdwa5', 'sepp'];

    public function testTheWrittenCatalogIsTodays(): void
    {
        self::assertSame(
            (new CatalogRenderer())->renderMarkdown($this->specs()),
            $this->page('docs/catalog.md'),
            'run `bin/console catalog --write`',
        );
    }

    public function testThePackedConvoyIsTodays(): void
    {
        self::assertStringContainsString(
            $this->page('scenes/packs/packed-convoy.yaml'),
            $this->display(new ScenePackCommand(), ['--owner' => self::OURS]),
            'run `bin/console scene:pack --owner=sdwa5 --owner=sepp --write`',
        );
    }

    public function testThePagesQuoteTheLibrarysTotals(): void
    {
        $summary = (new CatalogRenderer())->summary($this->specs());
        // What GMSS, PSL and Innschleife bring in their own vans, so neither ours nor a single member's.
        $borrowed = array_diff_key($summary['by_owner'], array_flip([...self::OURS, 'member']));

        $library = sprintf(
            '%d devices, %d units, %.1f kg',
            $summary['devices'],
            $summary['units'],
            $summary['total_weight_kg'],
        );
        $lent = sprintf('%.1f kg', array_sum(array_column($borrowed, 'weight_kg')));

        foreach (['README.md', 'docs/inventory.md'] as $page) {
            self::assertStringContainsString($library, $this->page($page), $page.' quotes other totals');
            self::assertStringContainsString($lent, $this->page($page), $page.' quotes another weight for the borrowed gear');
        }
    }

    public function testThePagesQuoteTodaysLoadPlan(): void
    {
        $withGenerator = $this->display(new LoadPlanCommand(), ['--owner' => self::OURS]);
        $without = $this->display(new LoadPlanCommand(), ['--owner' => self::OURS, '--exclude' => ['generator-25kva']]);

        self::assertSame(1, preg_match('/short by ([\d.]+) kg/', $withGenerator, $short), 'the generator fits now');
        self::assertGreaterThan(0, preg_match_all('/\(([\d.]+) kg spare\)/', $without, $spare));
        self::assertStringNotContainsString('NOT CARRIED', $without, 'the gear no longer fits without the generator');

        foreach (['README.md', 'docs/load.md'] as $page) {
            self::assertStringContainsString($short[1].' kg short', $this->page($page), $page);
            self::assertStringContainsString(
                sprintf('%.1f kg spare', array_sum(array_map(floatval(...), $spare[1]))),
                $this->page($page),
                $page,
            );
        }
    }

    /** @return list<DeviceSpec> */
    private function specs(): array
    {
        return (new SpecLoader($this->root().'/specs'))->loadAll()['specs'];
    }

    /** @param array<string, list<string>> $options */
    private function display(Command $command, array $options): string
    {
        $tester = new CommandTester($command);
        $tester->execute($options);

        return $tester->getDisplay(true);
    }

    private function page(string $path): string
    {
        return (string) file_get_contents($this->root().'/'.$path);
    }

    private function root(): string
    {
        return dirname(__DIR__, 2);
    }
}
