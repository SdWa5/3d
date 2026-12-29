<?php

declare(strict_types=1);

/*
 * Solves the rigs the builder lists into build/answers/, with the PHP the project is tested with. The page runs a newer
 * PHP, and its tests compare the answers of both.
 */

use App\Process\Parallel;
use App\Scene\SceneLoader;
use App\Spec\InvalidSpecException;
use App\Spec\SpecLoader;
use App\Web\Builder;
use Symfony\Component\Yaml\Exception\ParseException;

require __DIR__.'/../vendor/autoload.php';

$root = dirname(__DIR__);
$write = static function (string $name, array $answer) use ($root): void {
    $file = "$root/build/answers/$name.json";
    is_dir(dirname($file)) || mkdir(dirname($file), recursive: true);
    file_put_contents($file, json_encode($answer, JSON_THROW_ON_ERROR | JSON_PRESERVE_ZERO_FRACTION));
};

$devices = [];
foreach ((new SpecLoader("$root/specs"))->loadAll()['specs'] as $spec) {
    $devices[$spec->id] = $spec;
}
$builder = new Builder($devices);

// Generated scenes are far too many for a list, except those for the next event. The search finds the others.
$loader = new SceneLoader("$root/scenes");
$listed = [];
foreach ($loader->files() as $file) {
    $name = $loader->keyOf($file);
    if (!str_starts_with($name, 'generated/') || str_starts_with($name, 'generated/next-event-light/')) {
        $listed[$name] = $file;
    }
}

$solve = static function (string $file) use ($builder): array|string {
    try {
        return $builder->answer(['action' => 'open', 'text' => (string) file_get_contents($file)]);
    } catch (InvalidSpecException|ParseException $refused) {
        return $refused->getMessage();
    }
};
$solved = Parallel::map($listed, $solve);
foreach (array_filter($solved, is_string(...)) as $name => $reason) {
    echo "$name is not listed: $reason\n";
}
$solved = array_filter($solved, is_array(...));
foreach ($solved as $name => $answer) {
    $write("rigs/$name", $answer);
}
$write('listed', array_keys($solved));
echo count($solved), " rigs solved\n";
