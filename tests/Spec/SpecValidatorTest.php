<?php

declare(strict_types=1);

namespace App\Tests\Spec;

use App\Spec\DeviceSpec;
use App\Spec\InvalidSpecException;
use App\Spec\MeshRemoval;
use App\Spec\SpecValidator;
use App\Spec\Violation;
use App\Tests\Support\SpecFactory;
use PHPUnit\Framework\TestCase;

final class SpecValidatorTest extends TestCase
{
    /** What makes {@see framed()} a front of straight pieces whose side walls step back. */
    private const STEPPED = ['flat_m' => 0.2, 'wall_inset_m' => null, 'cheek_m' => 0.12];

    private SpecValidator $validator;

    protected function setUp(): void
    {
        $this->validator = new SpecValidator('/project');
    }

    public function testAValidSpecHasNoViolations(): void
    {
        self::assertSame([], $this->validate(SpecFactory::spec()));
    }

    public function testOurWindUpStandIsAValidMast(): void
    {
        self::assertSame([], $this->validate(SpecFactory::spec(self::mastGeometry())));
    }

    public function testTwoStackedHornsMayShareOneMouth(): void
    {
        // The arrangement the Tecnare has: apart on z, lined up on x, and the wall between them removed
        // for less than either horn is deep.
        $spec = SpecFactory::spec(['audio' => ['layout' => self::layout([
            ['id' => 'lf-up', 'kind' => 'horn', 'at_m' => [0.0, 0.12], 'mouth_m' => [0.4, 0.2],
                'throat_in' => 4.0, 'depth_m' => 0.2],
            ['id' => 'lf-lo', 'kind' => 'horn', 'at_m' => [0.0, -0.12], 'mouth_m' => [0.4, 0.2],
                'throat_in' => 4.0, 'depth_m' => 0.2, 'join' => ['with' => 'lf-up', 'depth_m' => 0.018]],
        ])]]);

        self::assertSame([], $this->validate($spec));
    }

    public function testAnOpenCellWithFinsAndColoursIsValid(): void
    {
        // The shape of PSL's ESX centre slot: a cell, a green brace across it, a turned white wall in it,
        // and a black cone beside it on a white cabinet.
        $spec = SpecFactory::spec(['audio' => ['layout' => self::layout([
            ['id' => 'slot', 'kind' => 'cell', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.3, 0.5], 'depth_m' => 0.4,
                'color' => '#22406e'],
            ['id' => 'brace', 'kind' => 'fin', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.3, 0.02], 'depth_m' => 0.02,
                'setback_m' => 0.03, 'color' => '#78b06e'],
            ['id' => 'wall', 'kind' => 'fin', 'at_m' => [-0.1, 0.0], 'mouth_m' => [0.02, 0.5], 'depth_m' => 0.3,
                'angle_deg' => 20.0],
            ['id' => 'woofer', 'kind' => 'cone', 'at_m' => [0.27, 0.0], 'diameter_in' => 9, 'depth_m' => 0.1,
                'color' => '#1b1a19'],
        ])]]);

        self::assertSame([], $this->validate($spec));
    }

    public function testABaffleSetBackBehindAFrontFrameIsValid(): void
    {
        self::assertSame([], $this->validate(SpecFactory::spec(self::framed())));
        self::assertSame([], $this->validate(SpecFactory::spec(self::framed(self::STEPPED))));
    }

    /**
     * @return iterable<string, array{array<string, mixed>, string}>
     */
    public static function rejectionCases(): iterable
    {
        yield 'baffle set back into a generated cabinet with no front frame' => [
            ['audio' => ['layout' => [...self::layout([]), 'inset_m' => 0.018]]],
            'audio.layout.inset_m (0.018) needs a geometry.front_frame or a mesh_override',
        ];
        yield 'front frame on a wedge' => [
            array_replace_recursive(self::framed(), ['geometry' => ['shape' => 'wedge', 'front_height_m' => 0.5]]),
            "geometry.front_frame only applies to shape 'box' or 'trapezoid', not 'wedge'",
        ];
        yield 'front frame on a mesh override' => [
            [...self::framed(), 'mesh_override' => ['path' => 'meshes/x.obj']],
            'geometry.front_frame needs a generated shell, not a mesh_override',
        ];
        yield 'front frame behind a grille frame' => [
            [...self::framed(), 'appearance' => ['grille' => ['inset_m' => 0.012, 'color' => '#0a0a0a']]],
            'geometry.front_frame and appearance.grille.inset_m both set the front back',
        ];
        yield 'front frame with no lid' => [
            self::framed(['lid_m' => 0.0]),
            'geometry.front_frame.lid_m must be greater than 0, got 0',
        ];
        yield 'front frame bowed past its baffle' => [
            self::framed(['bow_m' => 0.05]),
            'geometry.front_frame needs audio.layout.inset_m between its bow_m (0.05) and the depth (0.45), got 0.05',
        ];
        yield 'front frame around nothing' => [
            ['audio' => ['layout' => null]] + self::framed(),
            'geometry.front_frame needs audio.layout.inset_m between its bow_m (0.02) and the depth (0.45), got 0',
        ];
        yield 'front frame as deep as its cabinet' => [
            self::framed(['bow_m' => 0.45]),
            'geometry.front_frame needs audio.layout.inset_m between its bow_m (0.45) and the depth (0.45), got 0.05',
        ];
        yield 'front frame bowed past a half circle' => [
            array_replace_recursive(self::framed(['bow_m' => 0.4]), ['audio' => ['layout' => ['inset_m' => 0.42]]]),
            'geometry.front_frame.bow_m (0.4) must stay below half the width (0.4)',
        ];
        yield 'front frame whose lid meets its floor' => [
            self::framed(['lid_m' => 0.3]),
            'geometry.front_frame.lid_m (0.3) leaves nothing open between lid and floor of a cabinet 0.6 high',
        ];
        yield 'front frame straight across the whole width' => [
            self::framed(['flat_m' => 0.8]),
            'geometry.front_frame.flat_m (0.8) must stay below the width (0.8)',
        ];
        yield 'front frame whose side walls end nowhere' => [
            self::framed(['wall_inset_m' => null]),
            'geometry.front_frame needs either wall_inset_m, for side walls with a straight front edge, or cheek_m',
        ];
        yield 'front frame whose side walls are straight and step back' => [
            self::framed(['cheek_m' => 0.12]),
            'geometry.front_frame needs either wall_inset_m, for side walls with a straight front edge, or cheek_m',
        ];
        yield 'front frame whose side walls stand ahead of its corners' => [
            self::framed(['wall_inset_m' => 0.01]),
            'geometry.front_frame.wall_inset_m (0.01) must lie between its bow_m (0.02) and audio.layout.inset_m (0.05)',
        ];
        yield 'front frame whose side walls end on the baffle' => [
            self::framed(['wall_inset_m' => 0.05]),
            'geometry.front_frame.wall_inset_m (0.05) must lie between its bow_m (0.02) and audio.layout.inset_m (0.05)',
        ];
        yield 'front frame whose side walls meet' => [
            self::framed(['wall_m' => 0.4]),
            'geometry.front_frame.wall_m (0.4) leaves no opening between the side walls',
        ];
        yield 'front frame that steps back inside its own lid' => [
            self::framed([...self::STEPPED, 'cheek_m' => 0.05]),
            'geometry.front_frame.cheek_m (0.05) must lie between 0.05 and 0.27',
        ];
        yield 'front frame whose steps meet in the middle' => [
            self::framed([...self::STEPPED, 'cheek_m' => 0.27]),
            'geometry.front_frame.cheek_m (0.27) must lie between 0.05 and 0.27',
        ];
        yield 'mouth wider than the side walls of a front frame leave open' => [
            array_replace_recursive(self::framed(), ['audio' => ['layout' => ['features' => [['mouth_m' => [0.77, 0.3]]]]]]),
            "'lf': reaches past the baffle on x",
        ];
        // Between the walls of the plain box this mouth would still fit, with 5 mm to spare.
        yield 'mouth wider than a tapered front frame leaves open' => [
            array_replace_recursive(self::framed(), ['geometry' => ['shape' => 'trapezoid', 'back_width_m' => 0.6],
                'audio' => ['layout' => ['features' => [['mouth_m' => [0.755, 0.3]]]]]]),
            "'lf': reaches past the baffle on x",
        ];
        yield 'mouth taller than a front frame leaves open' => [
            array_replace_recursive(self::framed(), ['audio' => ['layout' => ['features' => [['mouth_m' => [0.5, 0.57]]]]]]),
            "'lf': reaches past the baffle on z",
        ];
        yield 'feature colour that is not hex' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'slot', 'kind' => 'cell', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.3, 0.3], 'depth_m' => 0.2,
                    'color' => 'blue'],
            ])]],
            "'slot': color 'blue' must be a #rrggbb hex colour",
        ];
        yield 'colour on a horn with no driver' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'horn', 'kind' => 'horn', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.2, 0.2],
                    'throat_in' => 1.4, 'depth_m' => 0.1, 'color' => '#ffffff'],
            ])]],
            'this horn has no driver_in',
        ];
        yield 'cell with a throat' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'slot', 'kind' => 'cell', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.3, 0.3], 'depth_m' => 0.2,
                    'throat_in' => 2.0],
            ])]],
            "'slot': throat_in has no meaning on a cell",
        ];
        yield 'cell without a mouth' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'slot', 'kind' => 'cell', 'at_m' => [0.0, 0.0], 'depth_m' => 0.2],
            ])]],
            "'slot': a cell needs mouth_m",
        ];
        yield 'fin with no thin edge' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'fin', 'kind' => 'fin', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.1, 0.3], 'depth_m' => 0.2],
            ])]],
            "'fin': a fin is a plate",
        ];
        yield 'fin turned past the side of the baffle' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'fin', 'kind' => 'fin', 'at_m' => [0.35, 0.0], 'mouth_m' => [0.02, 0.3], 'depth_m' => 0.3,
                    'angle_deg' => 30.0],
            ])]],
            "'fin': reaches past the baffle on x",
        ];
        yield 'fin set back past the back of the cabinet' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'fin', 'kind' => 'fin', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.02, 0.3], 'depth_m' => 0.4,
                    'setback_m' => 0.1],
            ])]],
            'past the cabinet',
        ];
        yield 'fin turned a quarter or more' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'fin', 'kind' => 'fin', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.02, 0.3], 'depth_m' => 0.1,
                    'angle_deg' => 90.0],
            ])]],
            'angle_deg must be between -90 and 90',
        ];
        yield 'an angle on something that neither turns, tilts nor bends' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'woofer', 'kind' => 'cone', 'at_m' => [0.0, 0.0], 'diameter_in' => 10, 'depth_m' => 0.1,
                    'angle_deg' => 10.0],
            ])]],
            "'woofer': angle_deg only applies to a fin, a cell or a tube",
        ];
        yield 'front image on a spec with a layout' => [
            ['front_image' => 'meshes/x.png', 'audio' => ['layout' => self::layout([
                ['id' => 'lf', 'kind' => 'cell', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.2, 0.1], 'depth_m' => 0.2],
            ])]],
            'front_image is only for a cabinet with no interior',
        ];
        yield 'front image on a spec with a mesh override' => [
            ['front_image' => 'meshes/x.png', 'mesh_override' => 'meshes/shell.glb'],
            'front_image needs the generated block',
        ];
        yield 'front colour under a front image' => [
            ['front_image' => 'meshes/x.png', 'appearance' => ['color' => '#0a0a0a', 'front_color' => '#f2f2f0']],
            'appearance.front_color and front_image both colour the front',
        ];
        yield 'front colour on a mesh override' => [
            ['mesh_override' => 'meshes/shell.glb', 'appearance' => ['color' => '#0a0a0a', 'front_color' => '#f2f2f0']],
            'appearance.front_color needs a generated shell',
        ];
        yield 'cut-out front image without an alpha channel' => [
            ['front_image' => ['path' => 'meshes/x.jpg', 'cutout' => true]],
            'front_image.cutout needs a PNG',
        ];
        yield 'front image with an unreadable extension' => [
            ['front_image' => 'meshes/x.tiff'],
            'has no importable extension',
        ];
        yield 'front image turned off a right angle' => [
            ['front_image' => ['path' => 'meshes/x.png', 'rotate_deg' => 7]],
            'front_image.rotate_deg is 7',
        ];
        yield 'front image at a zero scale' => [
            ['front_image' => ['path' => 'meshes/x.png', 'px_per_cm' => 0.0]],
            'front_image.px_per_cm is 0',
        ];
        yield 'negative width' => [
            ['geometry' => ['dimensions_m' => ['width' => -1.0, 'height' => 0.6, 'depth' => 0.45]]],
            'geometry.dimensions_m.width must be greater than 0',
        ];
        yield 'zero height' => [
            ['geometry' => ['dimensions_m' => ['width' => 0.8, 'height' => 0.0, 'depth' => 0.45]]],
            'geometry.dimensions_m.height must be greater than 0',
        ];
        yield 'chamfer too large' => [
            ['geometry' => ['chamfer_m' => 0.4]],
            'must stay below half the smallest edge',
        ];
        yield 'negative chamfer' => [
            ['geometry' => ['chamfer_m' => -0.01]],
            'geometry.chamfer_m must not be negative',
        ];
        yield 'zero weight' => [
            ['physical' => ['weight_kg' => 0.0]],
            'physical.weight_kg must be greater than 0',
        ];
        yield 'quantity below one' => [
            ['quantity' => 0],
            'quantity must be at least 1',
        ];
        yield 'id with underscores' => [
            ['id' => 'top_a'],
            'must be lowercase words separated by single dashes',
        ];
        yield 'bad colour' => [
            ['appearance' => ['color' => 'black']],
            'must be a #rrggbb hex colour',
        ];
        yield 'bad grille colour' => [
            ['appearance' => ['grille' => ['inset_m' => 0.012, 'color' => '#xyz']]],
            'appearance.grille.color',
        ];
        yield 'grille inset deeper than half the cabinet' => [
            ['appearance' => ['grille' => ['inset_m' => 0.3, 'color' => '#0a0a0a']]],
            'must stay below half the depth',
        ];
        yield 'subtype not valid for category' => [
            ['subtype' => 'tower'],
            "subtype 'tower' is not valid for category 'speaker'",
        ];
        yield 'self-built without an original' => [
            ['build' => 'self-built', 'clone_of' => null],
            'build is \'self-built\' but clone_of is missing',
        ];
        yield 'own design that still names an original' => [
            ['build' => 'own-design', 'provenance' => 'measured'],
            "clone_of is set but build is 'own-design'",
        ];
        yield 'clone with datasheet provenance but no original named' => [
            ['build' => 'self-built', 'clone_of' => null, 'provenance' => 'datasheet'],
            "provenance.dimensions is 'datasheet' but no clone_of names where that came from",
        ];
        yield 'clone whose weight cites plans with no original named' => [
            [
                'build' => 'self-built',
                'clone_of' => null,
                'provenance' => ['dimensions' => 'measured', 'weight' => 'plans'],
            ],
            "provenance.weight is 'plans' but no clone_of names where that came from",
        ];
        yield 'owner with spaces' => [
            ['owner' => 'Wall Bass'],
            "owner 'Wall Bass' must be lowercase words separated by single dashes",
        ];
        yield 'unknown clone reference' => [
            ['clone_of' => ['manufacturer' => 'Acme', 'model' => 'X1', 'reference' => 'hearsay']],
            "clone_of.reference 'hearsay' is unknown",
        ];
        yield 'flyable without rigging points' => [
            ['rigging' => ['flyable' => true, 'points' => []]],
            'flyable is true but no rigging.points',
        ];
        yield 'rigging points but not flyable' => [
            ['rigging' => [
                'flyable' => false,
                'points' => [['id' => 'top-left', 'position_m' => [-0.3, -0.2, 0.6]]],
            ]],
            'rigging.points are defined but rigging.flyable is false',
        ];
        yield 'rigging point outside the cabinet' => [
            ['rigging' => [
                'flyable' => true,
                'points' => [['id' => 'top-left', 'position_m' => [-0.3, -0.2, 9.0]]],
            ]],
            "rigging point 'top-left' is outside the cabinet on z",
        ];
        yield 'duplicate rigging point id' => [
            ['rigging' => [
                'flyable' => true,
                'points' => [
                    ['id' => 'top-left', 'position_m' => [-0.3, -0.2, 0.6]],
                    ['id' => 'top-left', 'position_m' => [0.3, -0.2, 0.6]],
                ],
            ]],
            "duplicate rigging point id 'top-left'",
        ];
        yield 'rigging-point origin without any points' => [
            ['geometry' => ['origin' => 'rigging-point']],
            "origin is 'rigging-point' but no rigging.points",
        ];
        yield 'coverage out of range' => [
            ['audio' => ['coverage_deg' => ['horizontal' => 400, 'vertical' => 60]]],
            'audio.coverage_deg.horizontal must be between 0 and 360',
        ];
        yield 'driver with no size' => [
            ['audio' => ['drivers' => [['size_in' => 0, 'type' => 'woofer', 'count' => 1]]]],
            'audio.drivers[0].size_in must be greater than 0',
        ];
        yield 'trapezoid without a back width' => [
            ['geometry' => ['shape' => 'trapezoid']],
            "geometry.back_width_m is required for shape 'trapezoid'",
        ];
        yield 'back width on a plain box' => [
            ['geometry' => ['back_width_m' => 0.5]],
            "geometry.back_width_m only applies to shape 'trapezoid'",
        ];
        yield 'back width wider than the front' => [
            ['geometry' => ['shape' => 'trapezoid', 'back_width_m' => 1.2]],
            'must not exceed geometry.dimensions_m.width',
        ];
        yield 'wedge without a front height' => [
            ['geometry' => ['shape' => 'wedge']],
            "geometry.front_height_m is required for shape 'wedge'",
        ];
        // The truss block, which is the taper rule's shape applied to a shape that is not a hexahedron at all:
        // required for its own shape, refused on any other, and its tubes have to fit the box everything else
        // measures a truss by.
        yield 'truss without its tubes stated' => [
            ['geometry' => ['shape' => 'truss']],
            "geometry.truss is required for shape 'truss'",
        ];
        yield 'truss block on a plain box' => [
            ['geometry' => ['truss' => self::truss()]],
            "geometry.truss only applies to shape 'truss'",
        ];
        yield 'truss with an impossible chord count' => [
            ['geometry' => ['shape' => 'truss', 'truss' => self::truss(['chords' => 5])]],
            'geometry.truss.chords must be 2, 3 or 4',
        ];
        yield 'chord fatter than the cross-section it sits in' => [
            ['geometry' => ['shape' => 'truss', 'truss' => self::truss(['chord_diameter_m' => 0.9])]],
            'does not fit the',
        ];
        yield 'bracing thicker than the chords it braces' => [
            ['geometry' => ['shape' => 'truss', 'truss' => self::truss(['diagonal_diameter_m' => 0.06])]],
            'is thicker than the chords',
        ];
        // The other two open-frame shapes. Same rule as the truss block — required for its shape, refused on any
        // other — plus the one physical check each that stops geometry escaping the stated bounding box.
        yield 'moving head without its parts stated' => [
            ['geometry' => ['shape' => 'moving-head']],
            "geometry.moving_head is required for shape 'moving-head'",
        ];
        yield 'moving head block on a plain box' => [
            ['geometry' => ['moving_head' => self::movingHead()]],
            "geometry.moving_head only applies to shape 'moving-head'",
        ];
        yield 'a base with no room for a head above it' => [
            ['geometry' => ['shape' => 'moving-head', 'moving_head' => self::movingHead(['base_height_m' => 0.6])]],
            'leaves no room for a head',
        ];
        yield 'base plus head taller than the fixture' => [
            ['geometry' => ['shape' => 'moving-head', 'moving_head' => self::movingHead(['head_length_m' => 0.5])]],
            'is taller than geometry.dimensions_m.height',
        ];
        yield 'a head too wide for its yoke' => [
            ['geometry' => ['shape' => 'moving-head', 'moving_head' => self::movingHead(['head_diameter_m' => 0.9])]],
            'does not fit the',
        ];
        yield 'scaffold without its frame stated' => [
            ['geometry' => ['shape' => 'scaffold']],
            "geometry.scaffold is required for shape 'scaffold'",
        ];
        yield 'scaffold block on a plain box' => [
            ['geometry' => ['scaffold' => self::scaffold()]],
            "geometry.scaffold only applies to shape 'scaffold'",
        ];
        // The mistake this catches is reading a working height off a label: a tower sold as AH7 has its platform at
        // 5 m, and a spec that put 7 in the box would clear a truss it does not clear.
        yield 'a platform above its own frame' => [
            ['geometry' => ['shape' => 'scaffold', 'scaffold' => self::scaffold(['platform_height_m' => 0.9])]],
            'is above the frame',
        ];
        yield 'posts too fat to leave a span between them' => [
            ['geometry' => ['shape' => 'scaffold', 'scaffold' => self::scaffold(['post_diameter_m' => 0.3])]],
            'leaves no span between posts',
        ];
        yield 'bracing thicker than the posts it braces' => [
            ['geometry' => ['shape' => 'scaffold', 'scaffold' => self::scaffold(['brace_diameter_m' => 0.06])]],
            'is thicker than the posts',
        ];
        // The wind-up stand. Same block rule as the other open frames, plus the checks that keep its tubes nested,
        // its stages overlapping and its legs on the footprint it states.
        yield 'mast without its parts stated' => [
            ['geometry' => ['shape' => 'mast', 'dimensions_m' => self::MAST_BOX]],
            "geometry.mast is required for shape 'mast'",
        ];
        yield 'mast block on a plain box' => [
            ['geometry' => ['mast' => self::mast()]],
            "geometry.mast only applies to shape 'mast'",
        ];
        yield 'a stage as wide as the tube it slides in' => [
            self::mastGeometry(['sections_m' => [0.060, 0.060, 0.040]]),
            'does not fit inside the tube below it',
        ];
        yield 'a mast with no stage' => [
            self::mastGeometry(['sections_m' => [0.060]]),
            'needs a sleeve and at least one stage',
        ];
        yield 'a sleeve wider than the column' => [
            self::mastGeometry(['sections_m' => [0.300, 0.050, 0.040]]),
            'is wider than the 0.203 m column',
        ];
        yield 'a spigot that does not fit the top stage' => [
            self::mastGeometry(['spigot_diameter_m' => 0.045]),
            'does not fit the top stage',
        ];
        // Two tubes of 1.63 m cannot reach 4 m from a 2.05 m collapse with any overlap left.
        yield 'stages that barely overlap' => [
            self::mastGeometry(['sections_m' => [0.060, 0.050]]),
            'under the 0.20 m a stage needs',
        ];
        yield 'a stand that collapses no lower than it extends' => [
            self::mastGeometry(['min_height_m' => 4.0]),
            'which is not below its 4 m full extension',
        ];
        yield 'a minimum height no taller than the folded stand' => [
            self::mastGeometry(['min_height_m' => 1.7]),
            'is not above the 1.75 m the stand folds to',
        ];
        yield "a hub below the sleeve's foot" => [
            self::mastGeometry(['hub_height_m' => 0.25]),
            "is not above the sleeve's foot at 0.300 m",
        ];
        yield 'two legs' => [
            self::mastGeometry(['legs' => 2]),
            'geometry.mast.legs must be 3 to 8',
        ];
        yield 'a spread narrower than the column' => [
            self::mastGeometry(['base_spread_m' => 0.1]),
            'is narrower than the column',
        ];
        yield 'an adapter longer than the spread' => [
            self::mastGeometry(['adapter' => [...self::MAST_ADAPTER, 'length_m' => 2.0]]),
            'reaches past the 1.6 m base spread',
        ];
        yield 'an adapter with no room for its spigot' => [
            self::mastGeometry(['adapter' => [...self::MAST_ADAPTER, 'height_m' => 0.08]]),
            'leaves no spigot',
        ];
        // The packed box. Only a shape `blender/lib` can draw packed may differ from its erected box, and a mast's
        // packed height is the transport length its own block states.
        yield 'a packed box on a shape nobody draws packed' => [
            ['transport' => ['dimensions_m' => ['width' => 0.8, 'height' => 0.3, 'depth' => 0.45], 'provenance' => 'estimated']],
            "which only a shape drawn folded may do (mast, scaffold), not 'box'",
        ];
        yield 'a packed box with no length' => [
            [...self::mastGeometry(), 'transport' => ['dimensions_m' => ['width' => 0.24, 'height' => 0.0, 'depth' => 0.3], 'provenance' => 'estimated']],
            'transport.dimensions_m.height must be greater than 0',
        ];
        yield 'a folded mast longer than its transport length' => [
            [...self::mastGeometry(), 'transport' => ['dimensions_m' => ['width' => 0.24, 'height' => 1.9, 'depth' => 0.3], 'provenance' => 'estimated']],
            'transport.dimensions_m.height (1.9) must equal geometry.mast.transport_length_m (1.75)',
        ];
        yield 'a mast that does not stand on the floor' => [
            ['geometry' => [...self::mastGeometry()['geometry'], 'origin' => 'geometric-center']],
            "needs origin 'bottom-center'",
        ];
        yield 'truss with no bay length' => [
            ['geometry' => ['shape' => 'truss', 'truss' => self::truss(['bay_length_m' => 0.0])]],
            'geometry.truss.bay_length_m must be greater than 0',
        ];
        yield 'mesh override Blender cannot read' => [
            ['mesh_override' => 'Achenbach 18.FCStd'],
            'Blender cannot read FreeCAD',
        ];
        yield 'baffle feature outside the baffle' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'horn', 'kind' => 'horn', 'at_m' => [0.38, 0.0], 'mouth_m' => [0.2, 0.2],
                    'throat_in' => 1.4, 'depth_m' => 0.1],
            ])]],
            "'horn': reaches past the baffle",
        ];
        yield 'baffle feature deeper than the cabinet' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'horn', 'kind' => 'horn', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.2, 0.2],
                    'throat_in' => 1.4, 'depth_m' => 0.9],
            ])]],
            'is deeper than the cabinet',
        ];
        yield 'horn without a throat' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'horn', 'kind' => 'horn', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.2, 0.2],
                    'depth_m' => 0.1],
            ])]],
            'a horn needs throat_in',
        ];
        yield 'cone without a diameter' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'w', 'kind' => 'cone', 'at_m' => [0.0, 0.0], 'depth_m' => 0.1],
            ])]],
            'a cone needs diameter_in',
        ];
        yield 'unknown feature kind' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'thing', 'kind' => 'port', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.1, 0.1],
                    'depth_m' => 0.1],
            ])]],
            "unknown kind 'port'",
        ];
        yield 'nested feature naming one that comes later' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'plug', 'kind' => 'horn', 'inside' => 'horn', 'mouth_m' => [0.05, 0.05],
                    'throat_in' => 1.0, 'depth_m' => 0.03],
                ['id' => 'horn', 'kind' => 'horn', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.2, 0.2],
                    'throat_in' => 1.4, 'depth_m' => 0.1],
            ])]],
            '`inside: horn` must name an earlier feature',
        ];
        yield 'unknown mouth profile' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'horn', 'kind' => 'horn', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.2, 0.2],
                    'throat_in' => 1.4, 'depth_m' => 0.1, 'profile' => 'conical'],
            ])]],
            "unknown profile 'conical'",
        ];
        yield 'unknown flare law' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'horn', 'kind' => 'horn', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.2, 0.2],
                    'throat_in' => 1.4, 'depth_m' => 0.1, 'flare' => 'tractrix'],
            ])]],
            "unknown flare 'tractrix'",
        ];
        yield 'too few sides for a mouth' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'horn', 'kind' => 'horn', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.2, 0.2],
                    'throat_in' => 1.4, 'depth_m' => 0.1, 'sides' => 2],
            ])]],
            'sides must be at least 3',
        ];
        yield 'unknown throat profile' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'horn', 'kind' => 'horn', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.2, 0.2],
                    'throat_in' => 1.4, 'depth_m' => 0.1, 'throat_profile' => 'round'],
            ])]],
            "unknown throat_profile 'round'",
        ];
        yield 'throat profile on a driver cone' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'w', 'kind' => 'cone', 'at_m' => [0.0, 0.0], 'diameter_in' => 12,
                    'depth_m' => 0.1, 'throat_profile' => 'elliptical'],
            ])]],
            'throat_profile only applies to a horn',
        ];
        yield 'sides on an elliptical mouth' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'horn', 'kind' => 'horn', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.2, 0.2],
                    'throat_in' => 1.4, 'depth_m' => 0.1, 'profile' => 'elliptical', 'sides' => 8],
            ])]],
            'sides has no meaning when neither the mouth nor the throat is a pyramid',
        ];
        yield 'sides on a driver cone' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'w', 'kind' => 'cone', 'at_m' => [0.0, 0.0], 'diameter_in' => 12,
                    'depth_m' => 0.1, 'sides' => 6],
            ])]],
            'sides only applies to a horn',
        ];
        yield 'join naming a feature that comes later' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'lf-lo', 'kind' => 'horn', 'at_m' => [0.0, -0.15], 'mouth_m' => [0.4, 0.2],
                    'throat_in' => 4.0, 'depth_m' => 0.2, 'join' => ['with' => 'lf-up', 'depth_m' => 0.04]],
                ['id' => 'lf-up', 'kind' => 'horn', 'at_m' => [0.0, 0.1], 'mouth_m' => [0.4, 0.2],
                    'throat_in' => 4.0, 'depth_m' => 0.2],
            ])]],
            '`join.with: lf-up` must name an earlier feature',
        ];
        yield 'join naming itself' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'horn', 'kind' => 'horn', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.2, 0.2],
                    'throat_in' => 1.4, 'depth_m' => 0.1, 'join' => ['with' => 'horn', 'depth_m' => 0.02]],
            ])]],
            'join.with names the feature itself',
        ];
        yield 'join with a driver cone' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'w', 'kind' => 'cone', 'at_m' => [0.0, 0.15], 'diameter_in' => 8, 'depth_m' => 0.1],
                ['id' => 'horn', 'kind' => 'horn', 'at_m' => [0.0, -0.15], 'mouth_m' => [0.2, 0.2],
                    'throat_in' => 1.4, 'depth_m' => 0.1, 'join' => ['with' => 'w', 'depth_m' => 0.02]],
            ])]],
            "join only works between horns, and 'w' is a cone",
        ];
        yield 'join on a driver cone' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'horn', 'kind' => 'horn', 'at_m' => [0.0, 0.15], 'mouth_m' => [0.2, 0.2],
                    'throat_in' => 1.4, 'depth_m' => 0.1],
                ['id' => 'w', 'kind' => 'cone', 'at_m' => [0.0, -0.15], 'diameter_in' => 8, 'depth_m' => 0.1,
                    'join' => ['with' => 'horn', 'depth_m' => 0.02]],
            ])]],
            'join only applies to a horn',
        ];
        yield 'join to a horn nested inside another' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'horn', 'kind' => 'horn', 'at_m' => [0.0, 0.15], 'mouth_m' => [0.2, 0.2],
                    'throat_in' => 1.4, 'depth_m' => 0.1],
                ['id' => 'plug', 'kind' => 'horn', 'inside' => 'horn', 'mouth_m' => [0.05, 0.05],
                    'throat_in' => 1.0, 'depth_m' => 0.03],
                ['id' => 'other', 'kind' => 'horn', 'at_m' => [0.0, -0.15], 'mouth_m' => [0.2, 0.2],
                    'throat_in' => 1.4, 'depth_m' => 0.1, 'join' => ['with' => 'plug', 'depth_m' => 0.02]],
            ])]],
            "join needs both horns on the baffle, and 'plug' sits inside 'horn'",
        ];
        yield 'join with no depth to it' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'lf-up', 'kind' => 'horn', 'at_m' => [0.0, 0.15], 'mouth_m' => [0.2, 0.2],
                    'throat_in' => 1.4, 'depth_m' => 0.1],
                ['id' => 'lf-lo', 'kind' => 'horn', 'at_m' => [0.0, -0.15], 'mouth_m' => [0.2, 0.2],
                    'throat_in' => 1.4, 'depth_m' => 0.1, 'join' => ['with' => 'lf-up', 'depth_m' => 0.0]],
            ])]],
            'join.depth_m must be greater than 0',
        ];
        yield 'join reaching past a throat' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'lf-up', 'kind' => 'horn', 'at_m' => [0.0, 0.15], 'mouth_m' => [0.2, 0.2],
                    'throat_in' => 1.4, 'depth_m' => 0.08],
                ['id' => 'lf-lo', 'kind' => 'horn', 'at_m' => [0.0, -0.15], 'mouth_m' => [0.2, 0.2],
                    'throat_in' => 1.4, 'depth_m' => 0.1, 'join' => ['with' => 'lf-up', 'depth_m' => 0.08]],
            ])]],
            'reaches the throat of the shallower horn',
        ];
        yield 'join between two overlapping mouths' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'lf-up', 'kind' => 'horn', 'at_m' => [0.0, 0.05], 'mouth_m' => [0.2, 0.2],
                    'throat_in' => 1.4, 'depth_m' => 0.1],
                ['id' => 'lf-lo', 'kind' => 'horn', 'at_m' => [0.0, -0.05], 'mouth_m' => [0.2, 0.2],
                    'throat_in' => 1.4, 'depth_m' => 0.1, 'join' => ['with' => 'lf-up', 'depth_m' => 0.02]],
            ])]],
            'there is nothing between them to remove',
        ];
        yield 'join between two mouths sitting diagonally' => [
            ['audio' => ['layout' => self::layout([
                ['id' => 'lf-up', 'kind' => 'horn', 'at_m' => [-0.25, 0.15], 'mouth_m' => [0.2, 0.2],
                    'throat_in' => 1.4, 'depth_m' => 0.1],
                ['id' => 'lf-lo', 'kind' => 'horn', 'at_m' => [0.25, -0.15], 'mouth_m' => [0.2, 0.2],
                    'throat_in' => 1.4, 'depth_m' => 0.1, 'join' => ['with' => 'lf-up', 'depth_m' => 0.02]],
            ])]],
            'lines up with \'lf-up\' on neither axis',
        ];
        yield 'join on a cabinet whose holes come from CAD' => [
            [
                'mesh_override' => 'meshes/sub.obj',
                'audio' => ['layout' => self::layout([
                    ['id' => 'lf-up', 'kind' => 'horn', 'at_m' => [0.0, 0.15], 'mouth_m' => [0.2, 0.2],
                        'throat_in' => 1.4, 'depth_m' => 0.1],
                    ['id' => 'lf-lo', 'kind' => 'horn', 'at_m' => [0.0, -0.15], 'mouth_m' => [0.2, 0.2],
                        'throat_in' => 1.4, 'depth_m' => 0.1, 'join' => ['with' => 'lf-up', 'depth_m' => 0.02]],
                ])],
            ],
            'join only applies to a generated cabinet',
        ];
        yield 'mesh override with unknown units' => [
            ['mesh_override' => ['path' => 'meshes/sub.obj', 'units' => 'inches']],
            "mesh_override.units 'inches' is unknown",
        ];
        yield 'paint region with a named colour' => [
            ['mesh_override' => self::paintedMesh(['color' => 'green'])],
            "color 'green' must be a #rrggbb hex colour",
        ];
        yield 'paint region with no size' => [
            ['mesh_override' => self::paintedMesh(['size_m' => [0.0, 0.1]])],
            'size_m and depth_m must be greater than 0',
        ];
        yield 'paint region measured from the floor' => [
            ['mesh_override' => self::paintedMesh(['at_m' => [0.0, 0.5]])],
            'at_m is measured from the centre of the front face',
        ];
        yield 'removal running backwards across x' => [
            ['mesh_override' => self::removedMesh(['x_m' => [0.1, -0.1]])],
            'x_m must run from the smaller x to the larger',
        ];
        yield 'removal with two corners' => [
            ['mesh_override' => self::removedMesh(['section_m' => [[0.0, 0.0], [0.1, 0.0]]])],
            'needs at least three [setback, z] corners',
        ];
        yield 'removal with a flat section' => [
            ['mesh_override' => self::removedMesh(['section_m' => [[0.0, 0.0], [0.1, 0.0], [0.2, 0.0]]])],
            'encloses no area',
        ];
        yield 'removal measured from the floor' => [
            ['mesh_override' => self::removedMesh(['section_m' => [[0.0, 0.31], [0.2, 0.31], [0.2, 0.5]]])],
            'section_m lies outside the cabinet',
        ];
        yield 'paint region deeper than the cabinet' => [
            ['mesh_override' => self::paintedMesh(['setback_m' => 0.4, 'depth_m' => 0.1])],
            'reaches past the 0.45 deep cabinet',
        ];
    }

    /**
     * @param array<string, mixed> $removal
     *
     * @return array<string, mixed>
     */
    private static function removedMesh(array $removal): array
    {
        return ['path' => 'meshes/sub.obj', 'remove' => [
            [...['x_m' => [-0.01, 0.01], 'section_m' => [[-0.01, -0.28], [0.3, -0.28], [0.3, 0.1], [-0.01, 0.15]]], ...$removal],
        ]];
    }

    /**
     * @param array<string, mixed> $region
     *
     * @return array<string, mixed>
     */
    private static function paintedMesh(array $region): array
    {
        return ['path' => 'meshes/sub.obj', 'paint' => [
            [...['at_m' => [0.0, 0.1], 'size_m' => [0.02, 0.3], 'depth_m' => 0.068, 'color' => '#78b06e'], ...$region],
        ]];
    }

    /**
     * @param list<array<string, mixed>> $features
     *
     * @return array<string, mixed>
     */
    private static function layout(array $features): array
    {
        return ['provenance' => 'estimated', 'inset_m' => 0.0, 'features' => $features];
    }

    /**
     * The factory's 0.8 x 0.6 x 0.45 box with its baffle 50 mm behind a valid front frame, for cases that break one
     * thing.
     *
     * @param array<string, float|null> $frame
     *
     * @return array<string, array<string, mixed>>
     */
    private static function framed(array $frame = []): array
    {
        return [
            'geometry' => ['front_frame' => ['lid_m' => 0.02, 'bow_m' => 0.02, 'wall_m' => 0.02, 'wall_inset_m' => 0.03, ...$frame]],
            'appearance' => ['grille' => null],
            'audio' => ['layout' => [...self::layout([
                ['id' => 'lf', 'kind' => 'horn', 'at_m' => [0.0, 0.0], 'mouth_m' => [0.5, 0.3], 'throat_in' => 8.0, 'depth_m' => 0.2],
            ]), 'inset_m' => 0.05]],
        ];
    }

    /**
     * A valid moving-head block against the factory's 0.8 x 0.6 x 0.45 box, for cases that break one thing.
     *
     * @param array<string, mixed> $overrides
     *
     * @return array<string, mixed>
     */
    private static function movingHead(array $overrides = []): array
    {
        return [
            'base_height_m' => 0.200,
            'yoke_arm_thickness_m' => 0.050,
            'head_diameter_m' => 0.300,
            'head_length_m' => 0.300,
            ...$overrides,
        ];
    }

    /**
     * A valid scaffold block against the same box.
     *
     * @param array<string, mixed> $overrides
     *
     * @return array<string, mixed>
     */
    private static function scaffold(array $overrides = []): array
    {
        return [
            'post_diameter_m' => 0.050,
            'brace_diameter_m' => 0.025,
            'platform_height_m' => 0.600,
            'platform_thickness_m' => 0.050,
            ...$overrides,
        ];
    }

    /** Our wind-up stand's column, which the mast cases are measured against. */
    private const MAST_BOX = ['width' => 0.203, 'height' => 4.0, 'depth' => 0.203];

    private const MAST_ADAPTER = ['length_m' => 0.400, 'bar_m' => 0.040, 'height_m' => 0.120, 'clamp_spacing_m' => 0.240];

    /**
     * A valid mast block against {@see MAST_BOX}, our Varytec's figures, for cases that break one thing.
     *
     * @param array<string, mixed> $overrides
     *
     * @return array<string, mixed>
     */
    private static function mast(array $overrides = []): array
    {
        return [
            'sections_m' => [0.060, 0.050, 0.040],
            'transport_length_m' => 1.750,
            'min_height_m' => 2.050,
            'hub_height_m' => 0.950,
            'spigot_diameter_m' => 0.035,
            'legs' => 3,
            'base_spread_m' => 1.600,
            'leg_width_m' => 0.030,
            'winch' => true,
            'adapter' => self::MAST_ADAPTER,
            ...$overrides,
        ];
    }

    /**
     * The whole geometry override for a mast spec, with the mast block broken where the case says.
     *
     * @param array<string, mixed> $overrides
     *
     * @return array{geometry: array<string, mixed>}
     */
    private static function mastGeometry(array $overrides = []): array
    {
        return ['geometry' => [
            'shape' => 'mast',
            'dimensions_m' => self::MAST_BOX,
            'chamfer_m' => 0.0,
            'mast' => self::mast($overrides),
        ]];
    }

    /**
     * A valid truss block, for cases that break exactly one thing about it.
     *
     * The values are the 300 mm class standard the shipped segments use, so a case that overrides nothing is
     * genuinely valid against the factory's 0.8 x 0.6 x 0.45 box.
     *
     * @param array<string, mixed> $overrides
     *
     * @return array<string, mixed>
     */
    private static function truss(array $overrides = []): array
    {
        return [
            'chords' => 3,
            'chord_diameter_m' => 0.050,
            'diagonal_diameter_m' => 0.020,
            'bay_length_m' => 0.500,
            ...$overrides,
        ];
    }

    /**
     * @param array<string, mixed> $overrides
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('rejectionCases')]
    public function testRejects(array $overrides, string $expectedMessage): void
    {
        $messages = $this->validate(SpecFactory::spec($overrides));

        self::assertNotSame([], $messages, 'expected at least one violation');
        self::assertTrue(
            (bool) array_filter($messages, static fn (string $m): bool => str_contains($m, $expectedMessage)),
            sprintf("no violation contained %s\ngot: %s", var_export($expectedMessage, true), implode(' | ', $messages)),
        );
    }

    public function testAMissingOverrideMeshIsAWarningNotAnError(): void
    {
        // Override meshes are third-party CAD this repo does not commit, so a spec naming a file the
        // current checkout lacks must not make the whole library invalid for everyone else.
        $violations = $this->validator->validate([SpecFactory::spec(['mesh_override' => 'meshes/nope.glb'])]);

        self::assertCount(1, $violations);
        self::assertFalse($violations[0]->isError());
        self::assertSame([], Violation::errorsIn($violations));
        self::assertCount(1, Violation::warningsIn($violations));
        self::assertStringContainsString('is not in this checkout', $violations[0]->message);
    }

    public function testAMissingFrontImageIsAWarningNotAnError(): void
    {
        // Same reasoning as an absent override mesh. A front photograph is binary and as often as not
        // somebody else's, so it is not committed, and a checkout without it must stay valid.
        $violations = $this->validator->validate([SpecFactory::spec(['front_image' => 'meshes/nope.png'])]);

        self::assertCount(1, $violations);
        self::assertFalse($violations[0]->isError());
        self::assertSame([], Violation::errorsIn($violations));
        self::assertStringContainsString('the front stays plain', $violations[0]->message);
    }

    public function testAFrontImageOnAPlainCabinetIsAccepted(): void
    {
        // The whole point of the feature: a cabinet with no interior is the one that gets a photograph,
        // and naming one must not itself be a fault. Errors only, because the file is deliberately not
        // in the checkout and that warning is correct.
        $violations = $this->validator->validate([SpecFactory::spec(['front_image' => 'meshes/tms4-front.png'])]);

        self::assertSame([], Violation::errorsIn($violations), 'a plain cabinet may name a front image');
    }

    public function testAFrontImageSizeIsCheckedAgainstTheCabinet(): void
    {
        // PSL's fronts are drawn at 1 px = 1 cm, which is what makes this checkable at all. The
        // factory cabinet is 0.8 x 0.6 m, so 80 x 60 px agrees and 80 x 100 px does not. An aspect
        // check alone would pass a photograph of a cabinet twice the size, which is the mix-up worth
        // catching in a fleet where borrowed subs share a shape and differ in how big they are.
        $dir = sys_get_temp_dir().'/front-image-'.bin2hex(random_bytes(4));
        mkdir($dir.'/meshes', 0o777, true);
        self::writePng($dir.'/meshes/right.png', 80, 60);
        self::writePng($dir.'/meshes/wrong.png', 80, 100);

        $validator = new SpecValidator($dir);

        $good = $validator->validate([SpecFactory::spec(['front_image' => 'meshes/right.png'])]);
        self::assertSame([], Violation::errorsIn($good));

        $bad = $validator->validate([SpecFactory::spec(['front_image' => 'meshes/wrong.png'])]);
        $messages = array_map(static fn (Violation $v): string => $v->message, Violation::errorsIn($bad));
        self::assertNotSame([], $messages);
        self::assertStringContainsString('a photograph of the wrong cabinet looks exactly like this', implode(' | ', $messages));

        array_map('unlink', glob($dir.'/meshes/*.png') ?: []);
        rmdir($dir.'/meshes');
        rmdir($dir);
    }

    public function testAQuarterTurnSwapsTheImageAxesBeforeTheSizeCheck(): void
    {
        // This is the part an eye cannot pin. A photograph taken of the cabinet lying down is 60 x 80
        // px for an upright 0.8 x 0.6 m cabinet, and it only agrees once the rotation is applied. A
        // check that ignored rotate_deg would reject exactly the file the rotation exists for.
        $dir = sys_get_temp_dir().'/front-image-'.bin2hex(random_bytes(4));
        mkdir($dir.'/meshes', 0o777, true);
        self::writePng($dir.'/meshes/lying.png', 60, 80);

        $validator = new SpecValidator($dir);

        $turned = $validator->validate([SpecFactory::spec(
            ['front_image' => ['path' => 'meshes/lying.png', 'rotate_deg' => 90]],
        )]);
        self::assertSame([], Violation::errorsIn($turned), 'a quarter turn should make the axes agree');

        $upright = $validator->validate([SpecFactory::spec(
            ['front_image' => ['path' => 'meshes/lying.png', 'rotate_deg' => 0]],
        )]);
        self::assertNotSame([], Violation::errorsIn($upright), 'without the turn the axes disagree');

        unlink($dir.'/meshes/lying.png');
        rmdir($dir.'/meshes');
        rmdir($dir);
    }

    private static function writePng(string $path, int $width, int $height): void
    {
        $image = imagecreatetruecolor($width, $height);
        imagepng($image, $path);
        imagedestroy($image);
    }

    public function testFactoryGearMayCiteItsOwnDatasheetWithoutNamingAClone(): void
    {
        // A bought cabinet's datasheet is its own — requiring a `clone_of` here would force a
        // fiction. Only a clone has to name the original its numbers were copied from.
        $spec = SpecFactory::spec([
            'build' => 'original',
            'clone_of' => null,
            'provenance' => 'datasheet',
        ]);

        self::assertSame([], $this->validate($spec));
    }

    public function testAnImpossibleDimensionDoesNotAlsoReportEveryRiggingPoint(): void
    {
        // The inverted bounding box would otherwise make every point look out of bounds, burying
        // the one error that actually needs fixing.
        $messages = $this->validate(SpecFactory::spec([
            'geometry' => ['dimensions_m' => ['width' => -0.8, 'height' => 0.6, 'depth' => 0.45]],
            'rigging' => [
                'flyable' => true,
                'points' => [['id' => 'top-left', 'position_m' => [-0.3, -0.2, 0.5]]],
            ],
        ]));

        self::assertCount(1, $messages, implode(' | ', $messages));
        self::assertStringContainsString('geometry.dimensions_m.width', $messages[0]);
    }

    public function testIdMustMatchTheFilename(): void
    {
        $spec = SpecFactory::spec([], '/project/specs/speakers/something-else.yaml');

        self::assertContains(
            "id 'top-a' does not match the filename 'something-else'",
            $this->validate($spec),
        );
    }

    public function testDuplicateIdsAreReportedOnBothFiles(): void
    {
        $specs = [
            SpecFactory::spec([], '/project/specs/speakers/top-a.yaml'),
            SpecFactory::spec([], '/project/specs/truss/top-a.yaml'),
        ];

        $violations = $this->validator->validate($specs);
        $messages = array_map(static fn ($violation): string => $violation->message, $violations);

        self::assertCount(2, $messages);
        self::assertStringContainsString("duplicate id 'top-a'", $messages[0]);
        self::assertStringContainsString('specs/truss/top-a.yaml', $messages[0]);
        self::assertStringContainsString('specs/speakers/top-a.yaml', $messages[1]);
    }

    public function testAStandInThatFillsTheSameBoxIsAccepted(): void
    {
        self::assertSame([], $this->validateStandIn(['geometry' => ['chamfer_m' => 0.02], 'physical' => ['weight_kg' => 40.0]]));
    }

    /**
     * @param array<string, mixed> $overrides on the spec that stands in
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('standInCases')]
    public function testAStandInHasToFitTheRigItIsDealtInto(array $overrides, string $expectedMessage): void
    {
        self::assertSame([$expectedMessage], $this->validateStandIn($overrides));
    }

    /**
     * @return iterable<string, array{array<string, mixed>, string}>
     */
    public static function standInCases(): iterable
    {
        yield 'a device nobody has' => [
            ['stands_in_for' => 'nope'],
            "stands_in_for 'nope' is not a device in this library",
        ];
        yield 'itself' => [
            ['stands_in_for' => 'top-b'],
            "stands_in_for 'top-b' stands in for another device itself, so name the one a rig asks for",
        ];
        yield 'something a rig does not deal by the unit' => [
            ['category' => 'rack', 'subtype' => 'amp', 'audio' => null],
            "stands_in_for 'top-a' only applies to a speaker, which a rig deals by the unit",
        ];
        yield 'another box from another owner' => [
            ['owner' => 'sepp', 'geometry' => ['dimensions_m' => ['width' => 0.8, 'height' => 0.6, 'depth' => 0.5]]],
            "stands_in_for 'top-a' needs the same owner, geometry.dimensions_m, because a rig is solved with that device alone",
        ];
    }

    public function testAnExistingMeshOverrideIsAccepted(): void
    {
        $dir = SpecFactory::tempDir();
        try {
            file_put_contents($dir.'/custom.glb', 'glb');
            $validator = new SpecValidator($dir);
            $spec = SpecFactory::spec(['mesh_override' => 'custom.glb'], $dir.'/top-a.yaml');

            self::assertSame([], array_map(
                static fn ($violation): string => $violation->message,
                $validator->validate([$spec]),
            ));
        } finally {
            SpecFactory::removeDir($dir);
        }
    }

    public function testAPaintRegionWithAMisspelledKeyIsRefusedWhileParsing(): void
    {
        $this->expectException(InvalidSpecException::class);
        $this->expectExceptionMessage("mesh_override.paint 1: unknown key 'colour'");

        SpecFactory::spec(['mesh_override' => self::paintedMesh(['colour' => '#78b06e'])]);
    }

    public function testARemovalStartingInFrontOfTheCabinetIsAccepted(): void
    {
        $dir = SpecFactory::tempDir();
        try {
            file_put_contents($dir.'/custom.glb', 'glb');
            $validator = new SpecValidator($dir);
            $spec = SpecFactory::spec(['mesh_override' => ['path' => 'custom.glb', 'remove' => [
                ['id' => 'divider', 'x_m' => [-0.0107, 0.0107], 'section_m' => [[-0.008, -0.28], [0.56, -0.28], [0.56, 0.0], [0.32, 0.05], [-0.008, 0.1]]],
            ]]], $dir.'/top-a.yaml');

            self::assertSame([], array_map(
                static fn ($violation): string => $violation->message,
                $validator->validate([$spec]),
            ));
            $removal = $spec->meshOverride?->remove[0];
            self::assertNotNull($removal);
            self::assertSame(['id' => 'divider', 'x_m' => [-0.0107, 0.0107], 'section_m' => [[-0.008, -0.28], [0.56, -0.28], [0.56, 0.0], [0.32, 0.05], [-0.008, 0.1]]], $removal->toArray());
        } finally {
            SpecFactory::removeDir($dir);
        }
    }

    public function testASquareRemovalSectionHasItsArea(): void
    {
        $removal = new MeshRemoval('box', [-0.1, 0.1], [[0.0, 0.0], [0.2, 0.0], [0.2, 0.3], [0.0, 0.3]]);

        self::assertEqualsWithDelta(0.06, $removal->sectionArea(), 1e-12);
    }

    public function testAPaintRegionInsideTheMeshIsAccepted(): void
    {
        $dir = SpecFactory::tempDir();
        try {
            file_put_contents($dir.'/custom.glb', 'glb');
            $validator = new SpecValidator($dir);
            $spec = SpecFactory::spec(['mesh_override' => ['path' => 'custom.glb', 'paint' => [
                ['id' => 'brace', 'at_m' => [0.0, 0.1], 'size_m' => [0.8, 0.02], 'depth_m' => 0.068, 'color' => '#78b06e'],
                ['at_m' => [0.3, -0.25], 'size_m' => [0.05, 0.1], 'depth_m' => 0.4, 'setback_m' => 0.05, 'color' => '#78B06E'],
            ]]], $dir.'/top-a.yaml');

            self::assertSame([], array_map(
                static fn ($violation): string => $violation->message,
                $validator->validate([$spec]),
            ));
            self::assertSame('paint-2', $spec->meshOverride->paint[1]->id);
            self::assertSame(
                ['id' => 'brace', 'at_m' => [0.0, 0.1], 'size_m' => [0.8, 0.02], 'depth_m' => 0.068, 'setback_m' => 0.0, 'color' => '#78b06e'],
                $spec->meshOverride->toArray()['paint'][0],
            );
        } finally {
            SpecFactory::removeDir($dir);
        }
    }

    /**
     * A `top-b` that stands in for the factory's `top-a`, with both in the library.
     *
     * @param array<string, mixed> $overrides on `top-b`
     *
     * @return list<string>
     */
    private function validateStandIn(array $overrides): array
    {
        return array_map(
            static fn (Violation $violation): string => $violation->message,
            $this->validator->validate([
                SpecFactory::spec(),
                SpecFactory::spec(['id' => 'top-b', 'stands_in_for' => 'top-a', ...$overrides]),
            ]),
        );
    }

    /**
     * @return list<string>
     */
    private function validate(DeviceSpec $spec): array
    {
        return array_map(
            static fn ($violation): string => $violation->message,
            $this->validator->validate([$spec]),
        );
    }
}
