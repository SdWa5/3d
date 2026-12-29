<?php

declare(strict_types=1);

/*
 * Runs in the visitor's browser: reads /request.json and prints Builder's answer as JSON. Warnings and errors go to
 * stderr, because the page reads everything printed as JSON.
 */

use App\Spec\InvalidSpecException;
use App\Spec\SpecLoader;
use App\Web\Builder;
use Symfony\Component\Yaml\Exception\ParseException;

// Only the log goes there. What this PHP displays always lands in the answer.
ini_set('display_errors', '0');
ini_set('log_errors', '1');

spl_autoload_register(static function (string $class): void {
    foreach (['App\\' => '/app/src/', 'Symfony\\Component\\Yaml\\' => '/app/yaml/'] as $prefix => $folder) {
        if (str_starts_with($class, $prefix)) {
            require $folder.str_replace('\\', '/', substr($class, strlen($prefix))).'.php';

            return;
        }
    }
});

/** The YAML library calls this for a duplicate key. Composer, which would load it, is not here. */
function trigger_deprecation(mixed ...$message): void
{
}

$devices = [];
foreach ((new SpecLoader('/app/specs'))->loadAll()['specs'] as $spec) {
    $devices[$spec->id] = $spec;
}

try {
    $request = json_decode((string) file_get_contents('/request.json'), true, 512, JSON_THROW_ON_ERROR);
    $answer = (new Builder($devices))->answer($request);
} catch (InvalidSpecException|ParseException $refused) {
    $answer = ['refused' => $refused->getMessage()];
}

echo json_encode($answer, JSON_THROW_ON_ERROR | JSON_PRESERVE_ZERO_FRACTION);
