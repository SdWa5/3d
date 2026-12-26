<?php

declare(strict_types=1);

namespace App\Tests\Build;

use App\Build\BlenderRunner;
use App\Build\ModelBuilder;
use App\Spec\DeviceSpec;
use App\Tests\Support\FakeProcessRunner;
use App\Tests\Support\SpecFactory;
use PHPUnit\Framework\TestCase;

final class ModelBuilderTest extends TestCase
{
    private string $project;

    protected function setUp(): void
    {
        $this->project = SpecFactory::tempDir();
    }

    protected function tearDown(): void
    {
        SpecFactory::removeDir($this->project);
    }

    public function testOutputPathsLiveUnderBuild(): void
    {
        $builder = $this->builder();
        $spec = $this->spec();

        self::assertSame($this->project.'/build/glb/top-a.glb', $builder->glbPath($spec));
        self::assertSame($this->project.'/build/blend/top-a.blend', $builder->blendPath($spec));
        self::assertSame($this->project.'/build/library/sdwa5-3d.blend', $builder->libraryPath());
    }

    public function testMissingOutputIsStale(): void
    {
        self::assertTrue($this->builder()->isStale($this->spec()));
    }

    public function testUpToDateOutputIsNotStale(): void
    {
        $spec = $this->spec();
        $this->writeOutputs($spec, time() + 10);

        self::assertFalse($this->builder()->isStale($spec));
    }

    public function testAnEditedSpecMakesTheModelStale(): void
    {
        $spec = $this->spec();
        $this->writeOutputs($spec, time() - 100);
        touch($spec->sourcePath, time());

        self::assertTrue($this->builder()->isStale($spec));
    }

    public function testAnEditedBuilderScriptMakesEveryModelStale(): void
    {
        $spec = $this->spec();
        $this->writeOutputs($spec, time() - 100);
        touch($spec->sourcePath, time() - 200);
        self::assertFalse($this->builder()->isStale($spec), 'precondition: up to date before the script changes');

        // A change to the geometry builder has to rebuild everything, not just edited specs.
        $script = $this->project.'/'.ModelBuilder::MODEL_SCRIPT;
        mkdir(dirname($script), 0o775, true);
        file_put_contents($script, '# builder');
        touch($script, time());

        self::assertTrue($this->builder()->isStale($spec));
    }

    public function testBuildWritesThePlanForBlender(): void
    {
        $spec = $this->spec();

        try {
            $this->builder()->build($spec);
        } catch (\RuntimeException) {
            // Expected: the fake Blender writes no files. The plan is what this test is about.
        }

        $planFile = $this->project.'/build/plans/top-a.json';
        self::assertFileExists($planFile);

        $plan = json_decode((string) file_get_contents($planFile), true, 512, JSON_THROW_ON_ERROR);
        self::assertSame('top-a', $plan['id']);
        self::assertSame($this->project.'/build/glb/top-a.glb', $plan['outputs']['glb']);
        self::assertSame(0.8, $plan['geometry']['dimensions_m']['width']);
    }

    public function testAFrontImageIsAppliedWheneverItsFileExists(): void
    {
        $file = SpecFactory::writeYaml($this->project.'/specs/speakers');
        $spec = SpecFactory::spec(['front_image' => 'meshes/front.png'], $file);

        // Named but not on disk: the plain block, and the record says so.
        self::assertSame(['front_image' => null], $this->builder()->builtWith($spec));

        mkdir($this->project.'/meshes', 0o775, true);
        file_put_contents($this->project.'/meshes/front.png', 'png');
        self::assertSame(['front_image' => $this->project.'/meshes/front.png'], $this->builder()->builtWith($spec));

        try {
            $this->builder()->build($spec);
        } catch (\RuntimeException) {
            // Expected: the fake Blender writes no files.
        }
        $plan = json_decode((string) file_get_contents($this->project.'/build/plans/top-a.json'), true, 512, JSON_THROW_ON_ERROR);
        self::assertSame($this->project.'/meshes/front.png', $plan['front_image']['path']);
    }

    public function testBuildFailsLoudlyWhenBlenderWritesNothing(): void
    {
        // Blender can exit 0 after a script error, so a silent no-op must not look like success.
        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessageMatches('/reported success but did not write/');
        $this->builder()->build($this->spec());
    }

    /** A device with a grille has two models: the open one under its own name and one with the grille on. */
    public function testADeviceWithAGrilleHasASecondModel(): void
    {
        $builder = $this->builder();
        $spec = $this->specWithAGrille();
        self::assertNull($builder->grilleGlbPath($this->spec()));
        self::assertSame($this->project.'/build/glb/top-a-grille.glb', $builder->grilleGlbPath($spec));

        $this->writeOutputs($spec, time() + 10);
        self::assertTrue($builder->isStale($spec), 'the second model is missing');
        touch($builder->grilleGlbPath($spec), time() + 10);
        self::assertFalse($builder->isStale($spec));
    }

    public function testBuildAsksForTheSecondModelAndMissesIt(): void
    {
        $spec = $this->specWithAGrille();
        $this->writeOutputs($spec, time() + 10);

        try {
            $this->builder()->build($spec);
            self::fail('the fake Blender wrote no second model');
        } catch (\RuntimeException $e) {
            self::assertStringContainsString('did not write '.$this->project.'/build/glb/top-a-grille.glb', $e->getMessage());
        }

        $plan = json_decode((string) file_get_contents($this->project.'/build/plans/top-a.json'), true, 512, JSON_THROW_ON_ERROR);
        self::assertSame($this->project.'/build/glb/top-a-grille.glb', $plan['outputs']['grille_glb']);
    }

    public function testLibraryPlanListsEveryDeviceWithItsWidth(): void
    {
        $spec = $this->spec();

        try {
            $this->builder()->buildLibrary([$spec]);
        } catch (\RuntimeException) {
            // Expected: no real Blender, so no library file appears.
        }

        $planFile = $this->project.'/build/plans/_library.json';
        self::assertFileExists($planFile);

        $plan = json_decode((string) file_get_contents($planFile), true, 512, JSON_THROW_ON_ERROR);
        self::assertSame($this->project.'/build/library/sdwa5-3d.blend', $plan['output']);
        self::assertCount(1, $plan['devices']);
        self::assertSame('top-a', $plan['devices'][0]['id']);
        self::assertSame(0.8, $plan['devices'][0]['width_m']);
        self::assertSame($this->project.'/build/blend/top-a.blend', $plan['devices'][0]['blend']);
    }

    private function builder(): ModelBuilder
    {
        $fake = new FakeProcessRunner();
        $fake->on('which ', 0, "/usr/bin/blender\n");
        $fake->on('--background', 0, 'pretending to build');

        return new ModelBuilder($this->project, new BlenderRunner($fake));
    }

    private function spec(): DeviceSpec
    {
        $file = SpecFactory::writeYaml($this->project.'/specs/speakers');

        return SpecFactory::spec([], $file);
    }

    private function specWithAGrille(): DeviceSpec
    {
        $file = SpecFactory::writeYaml($this->project.'/specs/speakers');
        $grille = ['id' => 'grille', 'kind' => 'grille', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.3, 0.2], 'depth_m' => 0.0015];
        $layout = ['provenance' => 'estimated', 'features' => [$grille]];

        return SpecFactory::spec(['audio' => ['layout' => $layout]], $file);
    }

    private function writeOutputs(DeviceSpec $spec, int $mtime): void
    {
        $builder = $this->builder();
        foreach ([$builder->glbPath($spec), $builder->blendPath($spec)] as $path) {
            if (!is_dir(dirname($path))) {
                mkdir(dirname($path), 0o775, true);
            }
            file_put_contents($path, 'x');
            touch($path, $mtime);
        }
    }
}
