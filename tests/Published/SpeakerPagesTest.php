<?php

declare(strict_types=1);

namespace App\Tests\Published;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * The README of every speaker under `published/` and `standalone/` is its page on sdwa5.org/docs. Below its first
 * lines, a table leads to the build plan, the model and the people behind it.
 */
final class SpeakerPagesTest extends TestCase
{
    /**
     * @return iterable<string, array{string}>
     */
    public static function pages(): iterable
    {
        foreach (['published', 'standalone'] as $shelf) {
            foreach (glob(\dirname(__DIR__, 2)."/$shelf/*/README.md") ?: [] as $page) {
                yield basename(\dirname($page)) => [$page];
            }
        }
    }

    #[DataProvider('pages')]
    public function testThePageNamesPlanModelAndCreditsBeforeItsFirstHeading(string $page): void
    {
        $rows = self::table($page);

        self::assertSame(['Build plan', '3D model', 'Credits'], array_values(array_diff(array_keys($rows), ['Cut list', 'At SdWa5'])));
        self::assertMatchesRegularExpression('/\]\(|^None/', $rows['Build plan'], 'a plan to open, or that there is none');
        self::assertMatchesRegularExpression('/\]\(https:|^Our own design/', $rows['Credits'], 'a way to whoever designed it');
    }

    /**
     * The viewer loads the file from `main`, so nothing here would notice a renamed one.
     */
    #[DataProvider('pages')]
    public function testTheViewerOpensTheModelOfThePage(string $page): void
    {
        $folder = \dirname($page);
        $id = basename($folder);
        if (!is_file("$folder/$id.glb")) {
            self::assertStringNotContainsString('3dviewer.net', (string) file_get_contents($page));

            return;
        }
        $file = basename(\dirname($folder))."/$id/$id.glb";

        self::assertStringContainsString("(https://3dviewer.net/#model=https://raw.githubusercontent.com/SdWa5/3d/main/$file)", self::table($page)['3D model']);
        self::assertStringContainsString("]($id.glb)", self::table($page)['3D model']);
    }

    /**
     * A speaker with a grille has a picture of it and a model to turn with it on.
     */
    #[DataProvider('pages')]
    public function testThePageShowsTheGrilleOfASpeakerThatHasOne(string $page): void
    {
        $folder = \dirname($page);
        $id = basename($folder);
        $text = (string) file_get_contents($page);

        foreach (['](preview-grille.png)', "]($id-grille.glb)", '/main/'.basename(\dirname($folder))."/$id/$id-grille.glb)"] as $link) {
            self::assertSame(is_file("$folder/$id-grille.glb"), str_contains($text, $link), $link);
        }
    }

    /**
     * A speaker SdWa5 has names its drivers, each with the data sheet of its maker.
     */
    #[DataProvider('pages')]
    public function testThePageOfASpeakerWeHaveNamesItsDrivers(string $page): void
    {
        $text = (string) file_get_contents($page);
        self::assertStringContainsString("\n## Drivers\n", $text);
        self::assertStringContainsString('| Driver | Rated power | Frequency range | Impedance | Sensitivity |', $text);
        if (!isset(self::table($page)['At SdWa5'])) {
            return;
        }

        self::assertStringContainsString('### Driver sensitivity', $text);
        self::assertStringContainsString('https://loudspeakerdatabase.com/', $text);
        self::assertMatchesRegularExpression('/\| [^|]+ \| \d+ W (?:nominal|AES) \| [\d,]+–[\d,]+ Hz \| 8 Ω \| \[?\d+(?:\.\d+)? dB/', $text);
        self::assertStringContainsString('[Drivers](#drivers)', self::table($page)['At SdWa5']);
        self::assertMatchesRegularExpression('/\n## Drivers\n(?:(?!\n## ).)*\[data sheet\]\(https:/s', (string) file_get_contents($page));
    }

    /**
     * @return array<string, string> second column by first, of the table without a header above the first heading
     */
    private static function table(string $page): array
    {
        $opening = explode("\n## ", (string) file_get_contents($page))[0];
        preg_match_all('/^\| (?!\|)(.+?) \| (.+) \|$/m', $opening, $rows);

        return array_combine($rows[1], $rows[2]);
    }
}
