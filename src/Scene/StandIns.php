<?php

declare(strict_types=1);

namespace App\Scene;

use App\Spec\DeviceSpec;

/**
 * Cabinets a scene reaches under another one's name, because a rig uses both kinds alike.
 *
 * Our third top is the case. It is modelled on the Tecnare M2122 without being one, so it has a spec and a model of its
 * own, and `stands_in_for: tecnare-m2122` in that spec says that a rig deals it as one more of them. A scene goes on
 * naming one device and a count, the solver sees three equal cabinets, and only the finished layout puts the self-built
 * one in its place.
 *
 * **Whatever counts gear reads the specs as they are**, because each states the units of its own kind only. The catalog
 * and the load plan list the two kinds as two devices without asking anything here.
 */
final class StandIns
{
    /**
     * How many cabinets a scene may deal under this device's name: its own, and those that stand in for it.
     *
     * @param array<string, DeviceSpec> $devicesById
     */
    public static function units(DeviceSpec $device, array $devicesById): int
    {
        $units = $device->quantity;
        foreach ($devicesById as $other) {
            if ($other->standsInFor === $device->id) {
                $units += $other->quantity;
            }
        }

        return $units;
    }

    /**
     * The device table a sweep deals from: every stand-in counted with the device it stands in for, and gone as a
     * device of its own. An event and `--quantity` therefore count both kinds under the one name as well.
     *
     * @param array<string, DeviceSpec> $devicesById
     *
     * @return array<string, DeviceSpec>
     */
    public static function pooled(array $devicesById): array
    {
        $pooled = [];
        foreach ($devicesById as $id => $device) {
            if (null === $device->standsInFor) {
                $pooled[$id] = $device->withQuantity(self::units($device, $devicesById));
            }
        }

        return $pooled;
    }

    /**
     * The finished layout, with stand-ins where a scene places more units of a device than exist.
     *
     * The middle ones across the stage are taken, so that a row of three stays symmetric. Where they stand decides
     * that, because a solved row may place its centre cabinet before the outer ones. It is a convention, since no
     * source says which cabinet stands where on a stage. A flown unit is taken only by a stand-in that may fly, and one
     * the scene places under its own name is not used a second time.
     *
     * @param list<PlacedDevice> $placed
     * @param array<string, DeviceSpec> $devicesById
     *
     * @return list<PlacedDevice>
     */
    public static function placed(array $placed, array $devicesById): array
    {
        foreach ($devicesById as $standIn) {
            $device = null === $standIn->standsInFor ? null : ($devicesById[$standIn->standsInFor] ?? null);
            if (null === $device) {
                continue;
            }

            $units = self::unitsOf($device, $placed);
            $takeable = $standIn->flyable
                ? $units
                : array_filter($units, static fn (PlacedDevice $entry): bool => null === $entry->flyPoint);
            $count = max(0, min(
                count($units) - $device->quantity,
                $standIn->quantity - count(self::unitsOf($standIn, $placed)),
                count($takeable),
            ));
            uasort($takeable, static fn (PlacedDevice $a, PlacedDevice $b): int => $a->position[0] <=> $b->position[0]);

            foreach (array_slice($takeable, intdiv(count($takeable) - $count, 2), $count, true) as $index => $entry) {
                $placed[$index] = $entry->withDevice($standIn);
            }
        }

        return array_values($placed);
    }

    /**
     * @param array<int, PlacedDevice> $placed
     *
     * @return array<int, PlacedDevice> with the index each has in the layout
     */
    private static function unitsOf(DeviceSpec $device, array $placed): array
    {
        return array_filter($placed, static fn (PlacedDevice $entry): bool => $entry->device->id === $device->id);
    }
}
