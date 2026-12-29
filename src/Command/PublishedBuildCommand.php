<?php

declare(strict_types=1);

namespace App\Command;

use App\Build\BlenderRunner;
use App\Build\ModelBuilder;
use App\Render\LightingPreset;
use App\Spec\DeviceSpec;
use Symfony\Component\Console\Input\InputArgument;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;
use Symfony\Component\Yaml\Yaml;

/**
 * Builds again what a package in `published/` shows of its speaker: its pictures and its model files.
 *
 * It runs the commands somebody would type one after the other, so a page cannot be left with half of them.
 */
final class PublishedBuildCommand extends BaseCommand
{
    protected function configure(): void
    {
        $this
            ->setName('published:build')
            ->setDescription('Build the pictures and the model files in published/<id>/ again')
            ->addArgument('id', InputArgument::IS_ARRAY, 'Device ids; omit for every package');
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $this->io = new SymfonyStyle($input, $output);

        $ids = $input->getArgument('id') ?: self::packages($this->projectDir());
        $devices = [];
        foreach ($this->loadSpecs()['specs'] as $spec) {
            $devices[$spec->id] = $spec;
        }
        foreach ($ids as $id) {
            $refusal = $this->refusal($id, $devices[$id] ?? null);
            if (null !== $refusal) {
                $this->io->error($refusal);

                return self::FAILURE;
            }
        }

        if (self::SUCCESS !== $this->delegate('models:build', ['--id' => $ids], $output)) {
            return self::FAILURE;
        }
        foreach ($ids as $id) {
            if (!$this->draw($id, $output) || !$this->copyModels($devices[$id])) {
                return self::FAILURE;
            }
        }
        $this->io->success(sprintf('%d package(s) built: %s', count($ids), implode(', ', $ids)));

        return self::SUCCESS;
    }

    /**
     * @return list<string> the device id of every package
     */
    public static function packages(string $projectDir): array
    {
        return array_map('basename', glob($projectDir.'/published/*', GLOB_ONLYDIR) ?: []);
    }

    /**
     * What `scene:render` is asked for, by the name of the picture: each view on the dark stage, and a twin on a light
     * ground for pages in light mode. `scale` is the closed speaker again, with the banana.
     *
     * @return array<string, array<string, bool|string>>
     */
    public static function pictures(bool $hasGrille): array
    {
        $pictures = [];
        foreach (['closed', ...($hasGrille ? ['grille'] : []), 'scale'] as $view) {
            $options = ['--resolution' => '1200x900', '--samples' => '128'] + match ($view) {
                'grille' => ['--grilles' => true],
                'scale' => ['--for-scale' => true],
                default => [],
            };
            $pictures['preview-'.$view] = $options;
            $pictures['preview-'.$view.'-light'] = $options + ['--lighting' => LightingPreset::StudioLight->value];
        }

        return $pictures;
    }

    private function refusal(string $id, ?DeviceSpec $spec): ?string
    {
        if (null === $spec) {
            return "No spec has the id '{$id}'";
        }
        if (!is_dir($this->projectDir().'/published/'.$id)) {
            return "published/{$id}/ does not exist — a new package starts with its folder and README.md";
        }
        $cad = $spec->meshOverride?->path;
        if (null !== $cad && !is_file($this->projectDir().'/'.$cad)) {
            return "{$cad} is not in this checkout, and the page of {$id} would show a plain block without it";
        }

        return null;
    }

    /**
     * Draw every picture of one speaker, from a scene that exists only as long as that takes.
     */
    private function draw(string $id, OutputInterface $output): bool
    {
        $scene = 'preview-'.$id;
        $file = $this->scenesDir().'/'.$scene.'.yaml';
        file_put_contents($file, Yaml::dump([
            'id' => $scene,
            'name' => 'Preview',
            'placements' => [['id' => 'one', 'device' => $id, 'at' => [0.0, 0.0]]],
        ]));

        try {
            if (self::SUCCESS !== $this->delegate('scene:build', ['scene' => $scene, '--force' => true], $output)) {
                return false;
            }
            $hasGrille = is_file("{$this->projectDir()}/build/glb/{$id}-grille.glb");
            foreach (self::pictures($hasGrille) as $picture => $options) {
                $target = "{$this->projectDir()}/published/{$id}/{$picture}.png";
                $exit = $this->delegate(
                    'scene:render',
                    ['scene' => $scene, '--out' => $target, '--force' => true] + $options,
                    $output,
                );
                if (self::SUCCESS !== $exit) {
                    return false;
                }
            }
        } finally {
            unlink($file);
        }

        return true;
    }

    /**
     * Replace the model files a package holds. One that holds none has none on purpose, because its CAD belongs to
     * somebody else, so none is ever added here.
     */
    private function copyModels(DeviceSpec $spec): bool
    {
        $builder = new ModelBuilder($this->projectDir(), new BlenderRunner($this->runner));
        foreach (array_filter([$builder->glbPath($spec), $builder->grilleGlbPath($spec)]) as $model) {
            $target = "{$this->projectDir()}/published/{$spec->id}/".basename($model);
            if (is_file($target) && !copy($model, $target)) {
                $this->io->error('Cannot write '.$this->relative($target));

                return false;
            }
        }

        return true;
    }
}
