<?php

declare(strict_types=1);

namespace App\Spec;

/**
 * What the paint of a cabinet is like to the touch. A spec that names none says nothing about it, and the cabinet is
 * drawn smooth.
 */
enum Finish: string
{
    /** Strukturlack: hard-wearing black paint with a fine relief. */
    case Textured = 'textured';
}
