<?php

declare(strict_types=1);

namespace App\Command;

use App\Process\ProcessRunner;
use App\Process\ProcOpenProcessRunner;
use App\Scene\SceneLoader;
use App\Scene\SceneSpec;
use App\Spec\DeviceSpec;
use App\Spec\InvalidSpecException;
use App\Spec\SpecLoader;
use App\Spec\SpecValidator;
use App\Spec\Violation;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\ArrayInput;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;

/**
 * Shared plumbing for the console commands: paths, spec loading and violation reporting.
 *
 * The ProcessRunner is injected with a real default so tests can swap in a fake without the
 * commands needing a container.
 */
abstract class BaseCommand extends Command
{
    protected SymfonyStyle $io;

    protected readonly ProcessRunner $runner;

    public function __construct(?ProcessRunner $runner = null, ?string $name = null)
    {
        parent::__construct($name);
        $this->runner = $runner ?? new ProcOpenProcessRunner();
    }

    /**
     * Repository root — src/Command is two levels below it.
     */
    protected function projectDir(): string
    {
        return dirname(__DIR__, 2);
    }

    protected function specsDir(): string
    {
        return $this->projectDir().'/specs';
    }

    protected function scenesDir(): string
    {
        return $this->projectDir().'/scenes';
    }

    /**
     * `$directory` with the scene's **own directory under `scenes/`** composed onto it.
     *
     * One rule applied to every directory a scene produces something in — the assembled `.blend`, the build plan,
     * the renders — so that everything derived from `scenes/generated/gmss/x.yaml` lands in
     * `<directory>/generated/gmss/` and nothing generated is ever mixed in with work somebody wrote by hand.
     * Composed onto whatever directory the caller already decided on, `--out-dir` included, rather than replacing it.
     *
     * **IT USED TO APPEND `generated` AND NOTHING ELSE, AND THAT WAS A DATA-LOSS BUG FROM 0.98.0 ONWARDS.** The
     * derived file was then named by the scene's `id`, which is its basename — and basenames stopped being unique
     * the moment the inventory became a folder. Eleven rigs wrote one `.blend`: the first inventory in sort order
     * won, and every other scene of that name was found to have an artifact newer than its own source and skipped
     * as up to date. Mirroring the whole relative directory is what makes a derived path as unique as its scene.
     * {@see SceneLoader::keyOf} carries the full argument.
     */
    protected function derivedDir(string $directory, SceneSpec $scene): string
    {
        $relative = (new SceneLoader($this->scenesDir()))->relativeDirOf($scene->sourcePath);

        return rtrim($directory, '/').('' === $relative ? '' : '/'.$relative);
    }

    /**
     * What a scene is filed under: its path below `scenes/`, without the extension.
     *
     * The one answer to "is this the same scene?" — used by the prune to compare the set that exists against the
     * set a run wrote, and by anything else that needs a name that cannot collide. `$scene->id` is the label and
     * is not that. See {@see SceneLoader::keyOf}.
     */
    protected function sceneKey(SceneSpec $scene): string
    {
        return (new SceneLoader($this->scenesDir()))->keyOf($scene->sourcePath);
    }

    /**
     * The scenes a `scene` argument names: every scene when it is omitted, every scene below a folder when it
     * names one, and otherwise the one scene an id or a path names.
     *
     * A folder is tried before an id, since no scene file is a directory. `scene:build` and `scene:render` shared
     * this method as two copies until a folder was added to it.
     *
     * @return list<SceneSpec>|null null when nothing matches, which has already been reported
     */
    protected function selectScenes(?string $nameOrPath): ?array
    {
        $loader = new SceneLoader($this->scenesDir());

        try {
            if (null === $nameOrPath) {
                return array_map([$loader, 'load'], $loader->files());
            }

            $folder = $loader->filesUnder($nameOrPath);
            if (null !== $folder) {
                if ([] === $folder) {
                    $this->io->error(sprintf("'%s' is a folder with no scene in it", $nameOrPath));

                    return null;
                }

                return array_map([$loader, 'load'], $folder);
            }

            ['scene' => $scene, 'known' => $known, 'ambiguous' => $ambiguous] = $loader->find($nameOrPath);
            // **AN ID THAT NAMES TEN SCENES IS NOT A SCENE**, and picking the first was how this behaved until the
            // inventory became a folder. Every generated rig of every inventory carries the same basename now, so
            // the answer is the paths and a request to name one.
            if ([] !== $ambiguous) {
                $this->io->error(sprintf(
                    "'%s' names %d scenes — say which, or name their folder:\n  %s",
                    $nameOrPath,
                    count($ambiguous),
                    implode("\n  ", array_map(fn (string $p): string => $this->relative($p), $ambiguous)),
                ));

                return null;
            }
            if (null === $scene) {
                $this->io->error(sprintf(
                    "Unknown scene '%s'%s",
                    $nameOrPath,
                    [] === $known ? '' : '. Available: '.implode(', ', $known),
                ));

                return null;
            }

            return [$scene];
        } catch (InvalidSpecException $e) {
            $this->io->error('Cannot read scene: '.$e->getMessage());

            return null;
        }
    }

    protected function loader(): SpecLoader
    {
        return new SpecLoader($this->specsDir());
    }

    protected function validator(): SpecValidator
    {
        return new SpecValidator($this->projectDir());
    }

    /**
     * Loads every spec, printing whatever failed to parse. Returns only the usable specs, so a
     * caller can decide whether to continue with a partial library or stop.
     *
     * @return array{specs: list<DeviceSpec>, errors: array<string, string>}
     */
    protected function loadSpecs(): array
    {
        $result = $this->loader()->loadAll();
        foreach ($result['errors'] as $file => $message) {
            $this->io->text(sprintf('<error>%s</error>: %s', $this->relative($file), $message));
        }

        return $result;
    }

    /**
     * @param list<Violation> $violations
     */
    protected function reportViolations(array $violations): void
    {
        $byFile = [];
        foreach ($violations as $violation) {
            $byFile[$violation->shortFile($this->projectDir())][] = $violation;
        }
        ksort($byFile);

        foreach ($byFile as $file => $entries) {
            $this->io->text("<comment>{$file}</comment>");
            foreach ($entries as $entry) {
                $marker = $entry->isError() ? '<error>✗</error>' : '<comment>!</comment>';
                $this->io->text("  {$marker} {$entry->message}");
            }
        }
    }

    /**
     * Validates and separates the two, so a caller can refuse on errors while still surfacing
     * warnings.
     *
     * @param list<DeviceSpec> $specs
     *
     * @return array{errors: list<Violation>, warnings: list<Violation>}
     */
    protected function checkSpecs(array $specs): array
    {
        $violations = $this->validator()->validate($specs);
        $warnings = Violation::warningsIn($violations);
        if ([] !== $warnings) {
            $this->reportViolations($warnings);
        }

        return ['errors' => Violation::errorsIn($violations), 'warnings' => $warnings];
    }

    protected function relative(string $path): string
    {
        $prefix = $this->projectDir().'/';

        return str_starts_with($path, $prefix) ? substr($path, strlen($prefix)) : $path;
    }

    /**
     * Streams Blender's output only when the user asked for it — a build otherwise prints
     * thousands of lines nobody reads.
     *
     * @return callable(string):void|null
     */
    protected function blenderOutputSink(OutputInterface $output): ?callable
    {
        if (!$output->isVerbose()) {
            return null;
        }

        return static function (string $chunk) use ($output): void {
            $output->write($chunk);
        };
    }

    /**
     * Run another command of this application, for one that is made of others.
     *
     * @param array<string, mixed> $arguments
     */
    protected function delegate(string $name, array $arguments, OutputInterface $output): int
    {
        $application = $this->getApplication();
        if (null === $application) {
            $this->io->error($this->getName().' has to run through the application, so it can find the other commands');

            return self::FAILURE;
        }

        return $application->find($name)->run(new ArrayInput($arguments), $output);
    }
}
