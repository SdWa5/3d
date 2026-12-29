<?php

declare(strict_types=1);

namespace App\Tests\Published;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Yaml\Yaml;

/**
 * The committed spec builds under `published/`, read straight from their .glb.
 *
 * Printed build plans link to these files by URL, so a missing file, a renamed one or a model that lost its
 * metadata would break a QR code on paper without anything else noticing. Each folder's README is also the device's
 * page on sdwa5.org/docs.
 */
final class PublishedModelsTest extends TestCase
{
    /** Devices whose CAD belongs to someone else, so their folder holds the page and its pictures only */
    private const WITHOUT_A_MODEL = ['skram'];

    /** The newest revision of the build plan, in both languages */
    private const FLEXY_PLANS = ['build-plan-rev-e-en.pdf', 'bauplan-rev-e-de.pdf'];

    /**
     * @return iterable<string, array{string}>
     */
    public static function devices(): iterable
    {
        foreach (glob(self::root().'/*', \GLOB_ONLYDIR) ?: [] as $dir) {
            yield basename($dir) => [basename($dir)];
        }
    }

    /**
     * @return iterable<string, array{string}>
     */
    public static function models(): iterable
    {
        foreach (self::devices() as $id => $arguments) {
            if (!\in_array($id, self::WITHOUT_A_MODEL, true)) {
                yield $id => $arguments;
            }
        }
    }

    /**
     * @return iterable<string, array{string}>
     */
    public static function glbFiles(): iterable
    {
        foreach (glob(self::root().'/*/*.glb') ?: [] as $path) {
            $file = basename(\dirname($path)).'/'.basename($path);
            yield $file => [$file];
        }
    }

    public function testThereAreModelsToCheck(): void
    {
        self::assertNotEmpty(iterator_to_array(self::models()), 'published/ holds no model folder');
    }

    #[DataProvider('models')]
    public function testEachModelShipsItsGlbAPreviewAndAReadme(string $id): void
    {
        foreach (["$id.glb", 'preview-closed.png', 'README.md'] as $file) {
            self::assertFileExists(self::root()."/$id/$file");
        }
    }

    public function testADeviceWithoutAModelShipsItsPageAndPicturesOnly(): void
    {
        foreach (self::WITHOUT_A_MODEL as $id) {
            $files = array_map(basename(...), glob(self::root()."/$id/*") ?: []);
            $pictures = preg_grep('/^(preview-\w+|cutaway|section)(-light)?\.(png|webp)$/', $files);
            self::assertSame(['README.md'], array_values(array_diff($files, $pictures)), $id);
        }
    }

    #[DataProvider('devices')]
    public function testEveryPreviewStandsOnADarkAndOnALightGround(string $id): void
    {
        foreach (glob(self::root()."/$id/preview-*.png") ?: [] as $file) {
            $name = basename($file, '.png');
            $dark = str_ends_with($name, '-light') ? substr($name, 0, -\strlen('-light')) : $name;
            foreach (["$dark.png", "$dark-light.png"] as $twin) {
                self::assertFileExists(self::root()."/$id/$twin");
            }
        }
    }

    #[DataProvider('devices')]
    public function testEachModelHasASpec(string $id): void
    {
        self::assertNotEmpty(glob(\dirname(self::root())."/specs/*/*/$id.yaml"), "$id has no spec");
    }

    #[DataProvider('devices')]
    public function testTheReadmeListsTheModel(string $id): void
    {
        self::assertStringContainsString("($id/", (string) file_get_contents(self::root().'/README.md'));
    }

    #[DataProvider('glbFiles')]
    public function testTheGlbNamesItselfAfterItsFolder(string $file): void
    {
        self::assertSame(\dirname($file), self::metadata(self::gltf($file))['id']);
    }

    /** Any other image may be somebody's photograph, so the bytes decide and not the name. */
    #[DataProvider('glbFiles')]
    public function testTheGlbCarriesNoImageButOurTileOfPaint(string $file): void
    {
        $gltf = self::gltf($file);
        $bytes = (string) file_get_contents(self::root()."/$file");
        // Behind the file's header and the JSON chunk with its own comes the header of the binary chunk.
        $binary = 20 + unpack('V', $bytes, 12)[1] + 8;
        $paint = file_get_contents(\dirname(self::root()).'/blender/lib/textured-paint.jpg');

        $others = [];
        foreach ($gltf['images'] ?? [] as $image) {
            $view = $gltf['bufferViews'][$image['bufferView'] ?? -1] ?? ['byteLength' => 0];
            if ($paint !== substr($bytes, $binary + ($view['byteOffset'] ?? 0), $view['byteLength'])) {
                $others[] = $image['name'] ?? 'unnamed';
            }
        }
        self::assertSame([], $others, "$file carries an image that may be a third-party photograph");
    }

    /**
     * The page opens with the drivers in view. A speaker whose spec has a grille ships a second model and picture.
     */
    #[DataProvider('models')]
    public function testASpeakerStandsOpenAndShipsItsGrilleBesideThat(string $id): void
    {
        $spec = Yaml::parseFile(glob(\dirname(self::root())."/specs/*/*/$id.yaml")[0]);
        $hasGrille = \in_array('grille', array_column($spec['audio']['layout']['features'] ?? [], 'kind'), true);

        self::assertSame([], self::grilleParts("$id/$id.glb"), "$id.glb wears its grille");
        foreach (["$id-grille.glb", 'preview-grille.png'] as $file) {
            self::assertSame($hasGrille, is_file(self::root()."/$id/$file"), $file);
        }
        if ($hasGrille) {
            $parts = self::grilleParts("$id/$id-grille.glb");
            self::assertNotEmpty($parts, "$id-grille.glb has no grille");
            self::assertNotContains(false, $parts, 'some strips face backward and would vanish');
        }
    }

    /**
     * A sheet with other holes than its spec states would look right, so the strips of the shipped one are counted. Each
     * is a rectangle of its own, and one more than there are holes runs each way.
     */
    public function testTheGrilleOfTheAchenbachHasTheHolesThatItsSpecStates(): void
    {
        $spec = Yaml::parseFile(\dirname(self::root()).'/specs/speakers/sepp/achenbach-18.yaml');
        $grille = array_column($spec['audio']['layout']['features'], null, 'kind')['grille'];
        $holes = (int) round(($grille['mouth_m'][0] - ($grille['pitch_m'] - $grille['hole_m'])) / $grille['pitch_m']);
        self::assertSame(56, $holes);

        $gltf = self::gltf('achenbach-18/achenbach-18-grille.glb');
        $sheets = array_values(array_filter($gltf['nodes'], static fn (array $node): bool => isset($node['extras']['sdwa5_grille'])));
        self::assertCount(1, $sheets);
        $corners = $gltf['meshes'][$sheets[0]['mesh']]['primitives'][0]['attributes']['POSITION'];
        self::assertSame(2 * ($holes + 1) * 4, $gltf['accessors'][$corners]['count']);
    }

    #[DataProvider('models')]
    public function testAMeshOverrideLiesInsideItsPackage(string $id): void
    {
        $spec = Yaml::parseFile(glob(\dirname(self::root())."/specs/*/*/$id.yaml")[0]);
        if (!isset($spec['mesh_override']['path'])) {
            self::markTestSkipped("$id is built without a mesh_override");
        }
        $path = $spec['mesh_override']['path'];
        self::assertStringStartsWith("published/$id/", $path, 'a published model must build from a committed mesh');
        self::assertFileExists(\dirname(self::root())."/$path");
    }

    public function testTheFlexyPlansTheQrCodesPointAtExist(): void
    {
        foreach (self::FLEXY_PLANS as $file) {
            self::assertStringStartsWith('%PDF-', (string) file_get_contents(self::root()."/flexy-folded-horn-hybrid/$file", length: 5));
        }
    }

    /**
     * The spec names the video that shows our cabinet. The plans, the model and the pages say the same one.
     */
    public function testEveryFlexyFileCreditsTheVideoOfItsSpec(): void
    {
        $spec = Yaml::parseFile(\dirname(self::root()).'/specs/speakers/sdwa5/flexy-folded-horn-hybrid.yaml');
        // The PDFs escape the address, so the video's ID is what every file has in common.
        parse_str((string) parse_url($spec['clone_of']['url'], \PHP_URL_QUERY), $query);
        $files = ['README.md', 'flexy-folded-horn-hybrid/README.md', 'flexy-folded-horn-hybrid/flexy-folded-horn-hybrid.glb'];
        foreach (self::FLEXY_PLANS as $plan) {
            $files[] = "flexy-folded-horn-hybrid/$plan";
        }

        foreach ($files as $file) {
            self::assertStringContainsString($query['v'], (string) file_get_contents(self::root()."/$file"), $file);
        }
    }

    public function testTheFlexyCadShipsWithThePlans(): void
    {
        foreach (['subwoofer-v28.obj', 'subwoofer-v28.x', 'subwoofer-v28-both-side-walls.obj', 'flexy-1to10.stl', 'horn-extension.FCStd', 'horn-extension.xlsx'] as $file) {
            self::assertFileExists(self::root()."/flexy-folded-horn-hybrid/cad/$file");
            self::assertStringContainsString("`$file`", (string) file_get_contents(self::root().'/flexy-folded-horn-hybrid/README.md'), "the README's CAD table lacks $file");
        }
    }

    public function testTheFlexyCutListShipsWithThePlans(): void
    {
        $lines = file(self::root().'/flexy-folded-horn-hybrid/flexy-cutlist.csv', \FILE_IGNORE_NEW_LINES);
        self::assertIsArray($lines);
        self::assertSame('Length,Width,Qty,Material,Label,Enabled', $lines[0]);
        self::assertGreaterThan(1, \count($lines));
    }

    private static function root(): string
    {
        return \dirname(__DIR__, 2).'/published';
    }

    /**
     * @return list<bool> for every part of a grille in the file, whether it is seen from both sides
     */
    private static function grilleParts(string $file): array
    {
        $gltf = self::gltf($file);
        $parts = [];
        foreach ($gltf['nodes'] as $node) {
            if (!isset($node['extras']['sdwa5_grille'])) {
                continue;
            }
            foreach ($gltf['meshes'][$node['mesh']]['primitives'] as $primitive) {
                $parts[] = $gltf['materials'][$primitive['material']]['doubleSided'] ?? false;
            }
        }

        return $parts;
    }

    /**
     * @return array<string, mixed>
     */
    private static function gltf(string $file): array
    {
        $bytes = (string) file_get_contents(self::root()."/$file");
        $header = unpack('Vmagic/Vversion/Vlength/VchunkLength/VchunkType', $bytes);
        self::assertIsArray($header);
        self::assertSame(0x46546C67, $header['magic'], "$file is not a GLB file");
        self::assertSame(0x4E4F534A, $header['chunkType'], 'the first chunk is not JSON');

        return json_decode(substr($bytes, 20, $header['chunkLength']), true, flags: \JSON_THROW_ON_ERROR);
    }

    /**
     * @param array<string, mixed> $gltf
     *
     * @return array<string, mixed>
     */
    private static function metadata(array $gltf): array
    {
        foreach ($gltf['nodes'] as $node) {
            if (isset($node['extras']['sdwa5_metadata'])) {
                return json_decode($node['extras']['sdwa5_metadata'], true, flags: \JSON_THROW_ON_ERROR);
            }
        }
        self::fail('no sdwa5_metadata in any node');
    }
}
