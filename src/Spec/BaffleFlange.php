<?php

declare(strict_types=1);

namespace App\Spec;

/**
 * The plate a bought horn or driver is screwed to the baffle with.
 *
 * It lies on the baffle and stands `proud_m` in front of it, rolled down to the baffle at its outer edge, and the
 * part's opening starts at its front. Every other feature sits behind the baffle. A flange may stand in front of it
 * because it goes no further than the layout's `inset_m`, so the model still fills exactly its declared box.
 */
final class BaffleFlange
{
    public const KEYS = ['size_m', 'radius_m', 'proud_m', 'screws_m'];

    /**
     * @param array{float, float} $sizeM width and height over all
     * @param float $radiusM radius of the four corners, half the shorter side for a round one
     * @param list<array{float, float}> $screwsM `[x, z]` from the flange's middle, one of each mirrored set
     */
    public function __construct(
        public readonly array $sizeM,
        public readonly float $radiusM,
        public readonly float $proudM,
        public readonly array $screwsM = [],
    ) {
    }

    public static function fromReader(?ArrayReader $reader): ?self
    {
        if (null === $reader) {
            return null;
        }

        $unknown = $reader->unknownKeys(self::KEYS);
        if ([] !== $unknown) {
            throw new InvalidSpecException(sprintf("flange: unknown key '%s' (allowed: %s)", $unknown[0], implode(', ', self::KEYS)));
        }

        $size = $reader->numberList('size_m');
        if (2 !== count($size)) {
            throw new InvalidSpecException('flange.size_m: expected [width, height]');
        }

        return new self(
            [$size[0], $size[1]],
            $reader->requireFloat('radius_m'),
            $reader->requireFloat('proud_m'),
            $reader->pointList('screws_m'),
        );
    }

    /**
     * Every screw of the flange. A stated one stands in all four quarters, or twice when it lies on an axis.
     *
     * @return list<array{float, float}>
     */
    public function screws(): array
    {
        $screws = [];
        foreach ($this->screwsM as [$x, $z]) {
            foreach ([[$x, $z], [-$x, $z], [$x, -$z], [-$x, -$z]] as $screw) {
                if (!in_array($screw, $screws, true)) {
                    $screws[] = $screw;
                }
            }
        }

        return $screws;
    }

    /**
     * @return array{size_m: array{float, float}, radius_m: float, proud_m: float, screws_m: list<array{float, float}>}
     */
    public function toArray(): array
    {
        return [
            'size_m' => $this->sizeM,
            'radius_m' => $this->radiusM,
            'proud_m' => $this->proudM,
            'screws_m' => $this->screws(),
        ];
    }
}
