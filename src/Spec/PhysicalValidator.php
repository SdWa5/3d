<?php

declare(strict_types=1);

namespace App\Spec;

/** Checks castor geometry and materials, and the handle recesses. */
final class PhysicalValidator
{
    /**
     * Four wheels have to fit their face with room between them, and only as many can lock as there are.
     *
     * @return list<string>
     */
    public function validate(Castors $castors, Dimensions $dimensions): array
    {
        $messages = [];
        if (!in_array($castors->face, Castors::FACES, true)) {
            $messages[] = sprintf("physical.castors.face '%s' must be one of %s", $castors->face, implode(', ', Castors::FACES));
        }
        if ($castors->diameterM <= 0.0 || $castors->diameterM > 0.2) {
            $messages[] = "physical.castors.diameter_m must be above 0 and at most 0.2 m, got {$castors->diameterM}";
        }
        if ($castors->locking < 0 || $castors->locking > Castors::COUNT) {
            $messages[] = sprintf('physical.castors.locking must be between 0 and %d, got %d', Castors::COUNT, $castors->locking);
        }
        if (null !== $castors->color && 1 !== preg_match(ValidationRules::COLOR_PATTERN, $castors->color)) {
            $messages[] = "physical.castors.color '{$castors->color}' must be a #rrggbb hex colour";
        }
        $across = 'back' === $castors->face ? $dimensions->width : $dimensions->depth;
        if (min($across, $dimensions->height) < 3 * $castors->diameterM) {
            $messages[] = "physical.castors: four {$castors->diameterM} m wheels do not fit the {$castors->face} face";
        }

        return $messages;
    }

    /**
     * A handle has to name faces that exist, and a stated recess has to be a shape that can be drawn and lie inside the
     * wall it is cut into.
     *
     * An imported mesh brings its own recesses, a wedge has a sloping lid and the other shapes have no walls, so none
     * of them can take a stated one.
     *
     * @return list<string>
     */
    public function validateHandle(string|HandleRecess $handle, DeviceSpec $spec): array
    {
        $unknown = array_diff(is_string($handle) ? [$handle] : $handle->faces, HandleRecess::FACES);
        if ([] !== $unknown) {
            return [sprintf("physical.handles: face '%s' must be one of %s", reset($unknown), implode(', ', HandleRecess::FACES))];
        }
        if (is_string($handle)) {
            return [];
        }

        if (null !== $spec->meshOverride || !in_array($spec->shape, [Shape::Box, Shape::Trapezoid], true)) {
            return ["physical.handles: a stated recess needs a generated shell of shape 'box' or 'trapezoid'"];
        }
        if ([] === $handle->faces || [] === $handle->atM) {
            return ['physical.handles: a stated recess needs at least one entry in faces and one in at_m'];
        }
        foreach (['size_m' => min($handle->sizeM), 'radius_m' => $handle->radiusM, 'depth_m' => $handle->depthM] as $key => $value) {
            if ($value <= 0.0) {
                return ["physical.handles: {$key} must be greater than 0, got {$value}"];
            }
        }
        if ($handle->radiusM > min($handle->sizeM) / 2) {
            return [sprintf(
                'physical.handles: radius_m (%s) must not exceed half the shorter side of size_m (%s)',
                $handle->radiusM,
                min($handle->sizeM) / 2,
            )];
        }
        if (!$handle->dentFits()) {
            return ["physical.handles: dent_m ({$handle->dentM}) does not fit between the tips of the recess"];
        }

        foreach ($handle->cutters($spec) as [, $floor]) {
            foreach ($floor as [$x, $y, $z]) {
                if (abs($y) >= $spec->dimensions->depth / 2 || abs($x) >= $spec->halfWidthAt($y) || $z <= 0.0 || $z >= $spec->dimensions->height) {
                    return ['physical.handles: a stated recess reaches out of the cabinet'];
                }
            }
        }

        return [];
    }
}
