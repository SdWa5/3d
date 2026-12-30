<?php

declare(strict_types=1);

namespace App\Web;

use App\Scene\Fault;
use App\Scene\Interpenetration;
use App\Scene\PlacedDevice;
use App\Scene\PlacementChecks;
use App\Scene\SceneCompiler;
use App\Scene\SceneReport;
use App\Scene\SceneSpec;
use App\Scene\StackDeal;
use App\Scene\StackShape;
use App\Spec\Category;
use App\Spec\DeviceSpec;
use App\Spec\FillOrder;
use App\Spec\InvalidSpecException;
use App\Spec\Violation;
use Symfony\Component\Yaml\Yaml;

/**
 * Answers the browser builder: opens a scene, arranges speakers for a stage, applies one edit to a wall, solves the wall
 * that somebody else in the lobby has sent, checks it and writes it as a scene file.
 *
 * A wall is a list of rows, and a row is one placement as a scene file holds it. The page keeps the rows it was given
 * and sends them back, so nothing is remembered between two requests.
 */
final class Builder
{
    /** Two heights closer than this are the same height. */
    private const SAME_HEIGHT_M = 1e-5;

    private const TRUSS_FLY_ID = 'truss';

    /** High enough for every cabinet to hang clear of the floor, however it is turned. */
    private const CLEAR_M = 100.0;

    /** Air between two stacks, as `scene:stack` leaves it. */
    private const CLEARANCE_M = 0.5;

    /** @param array<string, DeviceSpec> $devices by id */
    public function __construct(private readonly array $devices)
    {
    }

    /**
     * @param array<string, mixed> $request `action` and what it needs
     *
     * @return array<string, mixed>
     *
     * @throws InvalidSpecException when a file or an edit cannot be built
     */
    public function answer(array $request): array
    {
        return match ($request['action'] ?? null) {
            'devices' => ['devices' => $this->deviceList()],
            'open' => $this->open((string) $request['text']),
            'arrange' => ['walls' => $this->arranged($request['speakers'], $request['stage'])],
            'edit' => $this->wall($this->edited($request['rows'], $request['change'])),
            'solve' => $this->wall($this->compiled($request['rows'])),
            'write' => $this->write($request['rows'], (string) $request['name']),
            default => throw new InvalidSpecException('unknown action'),
        };
    }

    /** @return list<array<string, mixed>> */
    private function deviceList(): array
    {
        return array_values(array_map(static fn (DeviceSpec $device): array => [
            'id' => $device->id,
            'name' => $device->name,
            'category' => $device->category->value,
            'subtype' => $device->subtype,
            'size_m' => [$device->dimensions->width, $device->dimensions->depth, $device->dimensions->height],
            'weight_kg' => $device->weightKg,
            'extends' => Category::Truss === $device->category && 'tower' === $device->subtype
                ? [$device->mast?->collapsedHeightM() ?? 0.1, $device->dimensions->height]
                : null,
        ], $this->devices));
    }

    /** @return array<string, mixed> */
    private function open(string $text): array
    {
        $data = Yaml::parse($text);
        if (!is_array($data)) {
            throw new InvalidSpecException('this is not a scene file');
        }
        $scene = SceneSpec::fromArray($data, 'opened file');

        return ['name' => $scene->name] + $this->wall($this->placed($scene), renumber: true);
    }

    /**
     * Speakers for a stage, stacked in every shape that fits it, each wall once.
     *
     * @param array<string, int> $speakers how many of each device
     * @param array{width_m: float|int, height_m: float|int, stacks: int} $stage
     *
     * @return non-empty-list<array<string, mixed>>
     */
    private function arranged(array $speakers, array $stage): array
    {
        $order = FillOrder::everySpeaker(array_values($this->devices));
        $stacks = [];
        for ($stack = 0; $stack < $stage['stacks']; ++$stack) {
            foreach ($order as $device) {
                $count = StackDeal::dealAll($speakers[$device] ?? 0, $stack, $stage['stacks']);
                if ($count > 0) {
                    $stacks[$stack][] = ['device' => $device, 'count' => $count];
                }
            }
        }
        if ([] === $stacks || count($stacks) < $stage['stacks']) {
            throw new InvalidSpecException('A stack would stay empty. Take fewer stacks or more speakers.');
        }

        $walls = [];
        $refusals = [];
        foreach (StackShape::cases() as $shape) {
            try {
                $placed = $this->placed($this->stacked($stacks, $shape, $stage));
            } catch (InvalidSpecException $refused) {
                $refusals[] = $refused->getMessage();

                continue;
            }
            $wall = ['name' => ucfirst($shape->value).' wall'] + $this->wall($placed, renumber: true);
            $boxes = array_column($wall['cabinets'], 'box');
            sort($boxes);
            $walls[serialize($boxes)] ??= $wall;
        }
        if ([] === $walls) {
            // Rows are filled as wide as they may be, so a narrower stage can take what a wider one refuses.
            throw new InvalidSpecException(sprintf('These speakers do not fit on %s × %s m. Take fewer, or try another width or more height. (%s)', $stage['width_m'], $stage['height_m'], $refusals[0]));
        }

        return array_values($walls);
    }

    /**
     * Stacks side by side, each with its share of the width. They follow what `scene:stack` does: only a stack on its
     * own may slide, and the left one of a pair is the mirror of the right one.
     *
     * @param non-empty-list<non-empty-list<array{device: string, count: int}>> $stacks
     * @param array{width_m: float|int, height_m: float|int, stacks: int} $stage
     */
    private function stacked(array $stacks, StackShape $shape, array $stage): SceneSpec
    {
        $last = count($stacks) - 1;
        $width = ($stage['width_m'] - self::CLEARANCE_M * $last) / count($stacks);
        $placements = [];
        foreach ($stacks as $index => $from) {
            $placements[] = [
                'id' => 'stack-'.($index + 1),
                'at' => [($index - $last / 2) * ($width + self::CLEARANCE_M), 0.0],
                'stack' => [
                    'from' => $from,
                    'shape' => $shape->value,
                    'max_width_m' => $width,
                    'max_height_m' => $stage['height_m'],
                    'gap_m' => 0.02,
                    'mirror' => 2 * $index < $last,
                ] + (0 === $last ? ['slide_slack_m' => \INF] : []),
            ];
        }

        return SceneSpec::fromArray(['id' => 'arranged', 'name' => 'arranged', 'placements' => $placements], 'arranged');
    }

    /**
     * @param list<array<string, mixed>> $rows
     *
     * @return array<string, mixed>
     */
    private function write(array $rows, string $name): array
    {
        $id = 'wall-'.bin2hex(random_bytes(6));
        $text = Yaml::dump(['id' => $id, 'name' => '' === trim($name) ? $id : trim($name), 'placements' => $rows], 3, 2);
        $wall = $this->open($text);
        if (array_column($wall['cabinets'], 'box') !== array_column($this->wall($this->compiled($rows))['cabinets'], 'box')) {
            throw new InvalidSpecException('the written file does not build the same wall');
        }

        return ['file' => $id.'.yaml', 'text' => $text] + $wall;
    }

    /**
     * One edit: the changed cabinet lands, then everything it carried lands again, lowest first.
     *
     * @param list<array<string, mixed>> $rows
     * @param array<string, mixed> $change a row with its id, a new one for a new cabinet, or `{id, remove: true}`.
     *                                     `on` may name a support, or be `floor`. Without it the cabinet lands on the
     *                                     highest top below it
     *
     * @return list<PlacedDevice>
     */
    private function edited(array $rows, array $change): array
    {
        $wall = array_column($this->compiled($rows), null, 'placementId');
        // From here on lowest first, because a support has to land before what stands on it.
        uasort($wall, static fn (PlacedDevice $a, PlacedDevice $b): int => $a->position[2] <=> $b->position[2]);
        $id = (string) $change['id'];
        $supports = array_column($rows, 'on', 'id');
        $carried = isset($wall[$id]) ? self::carriedBy($wall[$id], $wall, $supports) : [];
        $resting = array_diff_key($wall, $carried, [$id => true]);

        $moved = [];
        $stays = false;
        if (true !== ($change['remove'] ?? false)) {
            $support = $change['on'] ?? null;
            unset($change['on']);
            $fly = $change['fly'] ?? null;
            $keepsHeight = null !== $fly && $fly == (array_column($rows, 'fly', 'id')[$id] ?? null);
            if ($keepsHeight) {
                // It is measured clear of the floor, because turned about its foot it can reach below that.
                $change['fly']['height_m'] += self::CLEAR_M;
            }
            $entry = $this->compiled([$change])[0];
            if ($keepsHeight) {
                $change['fly'] = $fly;
            }
            $isTurned = isset($wall[$id]) && self::samePlace($wall[$id], $entry);
            if ($isTurned && (self::lies($wall[$id]) || self::lies($entry))) {
                foreach ([0, 1] as $axis) {
                    $change['at'][$axis] += self::middle($wall[$id], $axis) - self::middle($entry, $axis);
                }
                if ($keepsHeight) {
                    // It has no foot, so it keeps its middle upwards as well, unless the floor is in its way or somebody
                    // gives it another height.
                    $change['fly']['height_m'] += self::CLEAR_M
                        + max(self::middle($wall[$id], 2) - self::middle($entry, 2), -$entry->worldBox()['min'][2]);
                }
            }
            if ($isTurned || $keepsHeight) {
                $entry = $this->compiled([$change])[0];
            }
            if (null === $entry->flyPoint) {
                if (null !== $support && 'floor' !== $support && !isset($resting[$support])) {
                    throw new InvalidSpecException("cannot stand on '{$support}'");
                }
                $entry = self::at($entry, match ($support) {
                    null => self::landing($entry, $resting, INF),
                    'floor' => 0.0,
                    default => $resting[$support]->topZ(),
                });
                $wasUp = isset($wall[$id]) && (null !== $wall[$id]->flyPoint || $wall[$id]->position[2] > 0.0);
                if (!$wasUp && $entry->position[2] > 0.0
                    && Category::Truss === $entry->device->category && 'tower' !== $entry->device->subtype) {
                    // A truss put up across stands is held at their heads, which a scene states as a height. One that is
                    // taken down lies on them from then on.
                    $entry = self::at($entry, $entry->liftedPosition()[2], self::TRUSS_FLY_ID);
                }
            }
            $stays = $isTurned && abs($entry->position[2] - $wall[$id]->position[2]) <= self::SAME_HEIGHT_M;
            $moved[$id] = $entry;
        }

        // A load goes where its support went, or falls to the next top below it. It never climbs onto what stood beside it.
        // Whatever else was above goes up where a cabinet that got taller in its place would push into it. One put somewhere
        // else has landed on top of everything there, so neither it nor its load pushes anything.
        $above = array_diff_key($wall, [$id => true]);
        foreach ($above as $key => $entry) {
            $isLoad = isset($carried[$key]) || isset($moved[$supports[$key] ?? '']);
            if (null !== $entry->flyPoint || (!$isLoad && !$stays)) {
                continue;
            }
            $below = array_filter($moved, static fn (string $other): bool => $wall[$other]->topZ() <= $entry->position[2] + PlacementChecks::CONTACT_TOLERANCE_M, \ARRAY_FILTER_USE_KEY);
            $height = self::landing($entry, $below, INF);
            if ($isLoad) {
                $height = max($height, self::landing($entry, $resting, $entry->position[2]));
            } elseif ($height <= $entry->position[2] + PlacementChecks::CONTACT_TOLERANCE_M) {
                continue;
            }
            $moved[$key] = self::at($entry, $height);
            unset($resting[$key]);
        }

        return array_values($resting + $moved);
    }

    /** Whether a cabinet was only turned, tipped or extended where it is. */
    private static function samePlace(PlacedDevice $before, PlacedDevice $after): bool
    {
        return [$before->position[0], $before->position[1]] === [$after->position[0], $after->position[1]];
    }

    /** Whether a cabinet is on its side or its back. It turns about its foot, so it would end up beside its place then, or above it. */
    private static function lies(PlacedDevice $entry): bool
    {
        return 0.0 !== fmod($entry->rollDeg(), 180.0) || abs($entry->pitchDeg()) > 45.0;
    }

    private static function middle(PlacedDevice $entry, int $axis): float
    {
        return array_sum(array_column($entry->worldBox(), $axis)) / 2;
    }

    /** The highest top at most at `$limit` that is below some part of the cabinet, or the floor. Nothing stands on what hangs. */
    private static function landing(PlacedDevice $entry, array $others, float $limit): float
    {
        $height = 0.0;
        foreach ($others as $other) {
            $top = $other->topZ();
            if (null === $other->flyPoint && $top > $height && $top <= $limit + self::SAME_HEIGHT_M
                && PlacementChecks::coveredFraction(self::at($entry, $top), [$other], 0) > 0.0) {
                $height = $top;
            }
        }

        return $height;
    }

    /**
     * What stands on a cabinet, and what stands on that, lowest first.
     *
     * @param array<string, PlacedDevice> $wall lowest first
     * @param array<string, string> $supports the named height reference also matters for a floating row
     *
     * @return array<string, PlacedDevice>
     */
    private static function carriedBy(PlacedDevice $carrier, array $wall, array $supports): array
    {
        $carriers = [$carrier->placementId => $carrier];
        $carried = [];
        foreach ($wall as $id => $entry) {
            if ($entry->placementId === $carrier->placementId || null !== $entry->flyPoint || $entry->position[2] < self::SAME_HEIGHT_M) {
                continue;
            }
            if (isset($carriers[$supports[$id] ?? '']) || PlacementChecks::coveredFraction($entry, array_values($carriers), 0) > 0.0) {
                $carriers[$id] = $carried[$id] = $entry;
            }
        }

        return $carried;
    }

    private static function at(PlacedDevice $entry, float $height, ?string $flyPoint = null): PlacedDevice
    {
        return new PlacedDevice(
            $entry->placementId,
            $entry->device,
            [$entry->position[0], $entry->position[1], $height],
            $entry->orientation,
            null === $flyPoint && $entry->seated,
            null,
            $flyPoint ?? $entry->flyPoint,
            $entry->scaleZ,
        );
    }

    /**
     * @param list<array<string, mixed>> $rows
     *
     * @return list<PlacedDevice>
     */
    private function compiled(array $rows): array
    {
        return [] === $rows ? [] : $this->placed(SceneSpec::fromArray(['id' => 'wall', 'name' => 'wall', 'placements' => $rows], 'wall'));
    }

    /** @return list<PlacedDevice> */
    private function placed(SceneSpec $scene): array
    {
        $solved = (new SceneCompiler($this->devices))->compile($scene);
        $errors = Violation::errorsIn($solved['violations']);
        if ([] !== $errors) {
            throw new InvalidSpecException($errors[0]->message);
        }

        return $solved['placed'];
    }

    /**
     * The rows of a wall, and where each cabinet is, what is wrong and what it adds up to.
     *
     * The rows are built once more by the compiler, and the answer describes that result, so what the page shows is
     * what the file will build.
     *
     * @param list<PlacedDevice> $placed
     *
     * @return array<string, mixed>
     */
    private function wall(array $placed, bool $renumber = false): array
    {
        $rows = self::rows($placed, $renumber);
        $placed = $this->compiled($rows);
        $summary = (new SceneReport())->summarise($placed);
        $stock = [];
        foreach ($summary['by_device'] as $id => $used) {
            $stock[] = ['device' => $id, 'used' => $used['count'], 'listed' => $this->devices[$id]->quantity];
        }

        return [
            'rows' => $rows,
            'cabinets' => array_map(static fn (PlacedDevice $entry): array => [
                'id' => $entry->placementId,
                'device' => $entry->device->id,
                'position_m' => $entry->liftedPosition(),
                'matrix' => $entry->orientation->matrix(),
                'box' => $entry->worldBox(),
                'stretch' => $entry->scaleZ,
                'packed' => $entry->device->folded,
                'size_m' => [$entry->device->dimensions->width, $entry->device->dimensions->depth, $entry->device->dimensions->height],
            ], $placed),
            'faults' => array_map(static fn (Fault $fault): array => $fault->toArray(), [
                ...PlacementChecks::floatingFaults($placed),
                ...Interpenetration::faults($placed, PlacementChecks::CONTACT_TOLERANCE_M),
            ]),
            'totals' => [
                'items' => $summary['cabinets'],
                'weight_kg' => round($summary['total_weight_kg'], 3),
                'width_m' => round($summary['footprint_m'][0], 4),
                'depth_m' => round($summary['footprint_m'][1], 4),
                'height_m' => round($summary['tallest_stack_m'], 4),
            ],
            'stock' => $stock,
        ];
    }

    /**
     * Each cabinet as a placement of its own, lowest first, because a support has to come before what stands on it.
     *
     * @param list<PlacedDevice> $placed
     *
     * @return list<array<string, mixed>>
     */
    private static function rows(array $placed, bool $renumber): array
    {
        usort($placed, static fn (PlacedDevice $a, PlacedDevice $b): int => $a->position[2] <=> $b->position[2]);
        $written = [];
        $rows = [];
        foreach ($placed as $entry) {
            $id = $renumber ? 'p'.(count($rows) + 1) : $entry->placementId;
            $row = ['id' => $id, 'device' => $entry->device->id, 'at' => [self::rounded($entry->position[0]), self::rounded($entry->position[1])]];
            if (null !== $entry->flyPoint) {
                // Rounded up, because a tilted cabinet that hangs right above the floor would else reach below it.
                $row['fly'] = ['height_m' => ceil(round($entry->position[2] * 1e6, 3)) / 1e6 + 0.0, 'id' => $entry->flyPoint];
            } elseif (abs($entry->position[2]) > self::SAME_HEIGHT_M) {
                $row['on'] = self::supportOf($entry, $written);
            }
            foreach (['yaw_deg' => $entry->yawDeg(), 'pitch_deg' => $entry->pitchDeg(), 'roll_deg' => $entry->rollDeg()] as $key => $angle) {
                if (0.0 !== self::rounded($angle)) {
                    $row[$key] = self::rounded($angle);
                }
            }
            if ($entry->device->folded) {
                $row['packed'] = true;
            } elseif (abs($entry->scaleZ - 1.0) > 1e-9) {
                $row['extend_to_m'] = self::rounded($entry->device->dimensions->height);
            }
            $written[$id] = $entry;
            $rows[] = $row;
        }

        return $rows;
    }

    /** Metres and degrees to six decimals, which YAML writes and reads back without loss. */
    private static function rounded(float $value): float
    {
        return round($value, 6) + 0.0;
    }

    /**
     * A cabinet that ends where this one begins, one below it if there is any. A cabinet over open air gets one beside
     * it, which keeps its height, and the check then reports it as floating.
     *
     * @param array<string, PlacedDevice> $written
     */
    private static function supportOf(PlacedDevice $entry, array $written): string
    {
        $beside = null;
        foreach ($written as $id => $other) {
            if (abs($other->topZ() - $entry->position[2]) > self::SAME_HEIGHT_M) {
                continue;
            }
            if (PlacementChecks::coveredFraction($entry, [$other], 0) > 0.0) {
                return (string) $id;
            }
            $beside ??= (string) $id;
        }

        return $beside ?? throw new InvalidSpecException(sprintf('nothing ends where %s stands, at %.3f m', $entry->device->id, $entry->position[2]));
    }
}
