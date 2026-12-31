<?php

declare(strict_types=1);

namespace App\Tests\Web;

use App\Lobby\Lobbies;
use App\Lobby\Lobby;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class LobbyTest extends TestCase
{
    private const HOUR = 3600;

    /** @return array<string, mixed> */
    private static function row(string $id, mixed ...$more): array
    {
        return ['id' => $id, 'device' => 'some-device', 'at' => [0.5, 0.0], ...$more];
    }

    public function testEveryPlaceIsGivenOnceAndAgainAfterSomebodyLeft(): void
    {
        $lobby = new Lobby(0);
        $places = array_map(static fn (): ?int => $lobby->enter(), range(1, Lobby::PLACES));

        self::assertSame(range(0, Lobby::PLACES - 1), $places);
        self::assertNull($lobby->enter());
        $lobby->leave(3, 10);
        self::assertSame(3, $lobby->enter());
    }

    public function testAnEditOfAnOlderWallIsNotTaken(): void
    {
        $lobby = new Lobby(0);

        self::assertSame(0, $lobby->state(0)['revision']);
        self::assertTrue($lobby->put([self::row('p1')], 0, 0));
        self::assertFalse($lobby->put([self::row('p2')], 0, 0));
        self::assertSame(['revision' => 1, 'round' => 0, 'ends_s' => self::HOUR, 'rows' => [self::row('p1')]], $lobby->state(0));
        self::assertTrue($lobby->put([self::row('p1'), self::row('p2')], 1, 5));
        self::assertSame(self::HOUR - 5, $lobby->state(5)['ends_s']);
    }

    public function testAnotherWallReplacesWhateverIsThere(): void
    {
        $lobby = new Lobby(0);
        $lobby->put([self::row('p1')], 0, 0);

        self::assertTrue($lobby->put([self::row('p9')], null, 100));
        self::assertSame(['revision' => 2, 'round' => 1, 'ends_s' => self::HOUR, 'rows' => [self::row('p9')]], $lobby->state(100));
    }

    public function testTheLobbyStartsAfreshWhenTheTimeOfItsWallIsUp(): void
    {
        $lobby = new Lobby(0);
        self::assertFalse($lobby->startAfresh(self::HOUR * 9));

        $lobby->put([self::row('p1')], 0, 0);
        self::assertFalse($lobby->startAfresh(self::HOUR - 1));
        self::assertTrue($lobby->startAfresh(self::HOUR));
        self::assertSame(['revision' => 2, 'round' => 1, 'ends_s' => null, 'rows' => []], $lobby->state(self::HOUR));
        self::assertFalse($lobby->startAfresh(self::HOUR * 9));

        self::assertTrue($lobby->back(self::HOUR));
        self::assertSame([self::row('p1')], $lobby->state(self::HOUR)['rows']);
    }

    public function testAnEmptyLobbyIsForgottenAfterAWhile(): void
    {
        $lobby = new Lobby(0);
        $place = $lobby->enter();
        self::assertIsInt($place);

        self::assertFalse($lobby->isOver(self::HOUR));
        $lobby->leave($place, self::HOUR);
        self::assertFalse($lobby->isOver(self::HOUR + 119));
        self::assertTrue($lobby->isOver(self::HOUR + 120));
    }

    public function testOlderWallsComeBackOneByOneAndThenTheNewestAgain(): void
    {
        $lobby = new Lobby(0);
        self::assertFalse($lobby->back(0));

        $lobby->put([self::row('p1')], 0, 100);
        $lobby->put([self::row('p2')], null, 200);
        $lobby->put([], null, 300);
        $shown = [];
        for ($press = 0; $press < 3; ++$press) {
            self::assertTrue($lobby->back(400 + $press));
            $shown[] = array_column($lobby->state(400)['rows'], 'id');
        }

        self::assertSame([['p2'], ['p1'], ['p2']], $shown);
    }

    public function testGoingBackKeepsTheWallItLeaves(): void
    {
        $lobby = new Lobby(0);
        $lobby->put([self::row('p1')], 0, 100);
        $lobby->put([self::row('p2')], null, 200);
        // Right after the one before, so on its own it would not be kept.
        $lobby->put([self::row('p3')], 2, 201);

        $lobby->back(202);
        self::assertSame(['p1'], array_column($lobby->state(202)['rows'], 'id'));
        $lobby->back(203);
        self::assertSame(['p3'], array_column($lobby->state(203)['rows'], 'id'));
    }

    public function testManyEditsPushNoOlderWallOutAtOnce(): void
    {
        $lobby = new Lobby(0);
        $lobby->put([self::row('p1')], 0, 100);
        $lobby->put([], null, 200);
        for ($edit = 0; $edit < 500; ++$edit) {
            self::assertTrue($lobby->put([self::row('p2', yaw_deg: $edit)], 2 + $edit, 201));
        }

        $lobby->back(202);
        self::assertSame(['p1'], array_column($lobby->state(202)['rows'], 'id'));
    }

    public function testAWallThatIsReplacedRightAwayComesBackToo(): void
    {
        $lobby = new Lobby(0);
        $lobby->put([self::row('p1')], 0, 100);
        $lobby->put([self::row('p2')], null, 200);
        $lobby->put([], null, 201);

        $lobby->back(202);
        self::assertSame(['p2'], array_column($lobby->state(202)['rows'], 'id'));
    }

    public function testWhatSomebodyHoldsIsAnItemOrNothing(): void
    {
        $lobby = new Lobby(0);
        $place = $lobby->enter();
        self::assertIsInt($place);

        self::assertTrue($lobby->hold($place, 'p12'));
        self::assertFalse($lobby->hold($place, 'p12'));
        self::assertSame([$place => 'p12'], $lobby->people());
        self::assertTrue($lobby->hold($place, 'some words'));
        self::assertSame([$place => null], $lobby->people());
    }

    public function testAWallAsTheBuilderWritesItGetsThrough(): void
    {
        $rows = [
            self::row('p1', yaw_deg: 90, extend_to_m: 1.85),
            self::row('p2', on: 'p1', pitch_deg: -2.5, roll_deg: 90.0),
            self::row('p3', on: 'floor', packed: true),
            self::row('p4', fly: ['height_m' => 3.2, 'id' => 'truss']),
        ];
        $lobby = new Lobby(0);

        self::assertTrue($lobby->put($rows, 0, 0));
        self::assertSame($rows, $lobby->state(0)['rows']);
    }

    public function testAPrivateWallHasNoHourAndWaitsADay(): void
    {
        $lobby = new Lobby(0, true);
        $place = $lobby->enter();
        self::assertIsInt($place);
        $lobby->put([self::row('p1')], 0, 0);
        self::assertNull($lobby->state(0)['ends_s']);
        self::assertFalse($lobby->startAfresh(self::HOUR * 99));

        $lobby->leave($place, self::HOUR);
        self::assertFalse($lobby->isOver(self::HOUR * 25 - 1));
        self::assertTrue($lobby->isOver(self::HOUR * 25));

        self::assertTrue((new Lobby(0, true))->isOver(120), 'nothing waits without a wall');
    }

    public function testOlderWallsKeepEveryDigit(): void
    {
        $lobby = new Lobby(0);
        $rows = [self::row('p1', yaw_deg: 90.0, pitch_deg: 0.1 + 0.2, fly: ['height_m' => 3, 'id' => 'truss'])];
        $lobby->put($rows, 0, 0);
        $lobby->put([], null, 1);

        $lobby->back(2);
        self::assertSame($rows, $lobby->state(2)['rows']);
    }

    public function testTheOthersHearOfAFigureOnceUntilItMoves(): void
    {
        $lobby = new Lobby(0);
        $place = $lobby->enter();
        self::assertIsInt($place);
        self::assertSame([], $lobby->moved());

        $lobby->step($place, [1.5, -4, 0, 3.1, 'stand']);
        $lobby->step($place, [1.5, -3.5, 0, 3.1, 'crouch']);
        self::assertSame([$place => [1.5, -3.5, 0, 3.1, 'crouch']], $lobby->moved());
        self::assertSame([], $lobby->moved());
        $lobby->step($place, [1.5, -3.5, 0, 3.1, 'crouch']);
        self::assertSame([], $lobby->moved());
        self::assertSame([$place => [1.5, -3.5, 0, 3.1, 'crouch']], $lobby->figures());

        $lobby->leave($place, 10);
        self::assertSame([$place => null], $lobby->moved());
        self::assertSame([], $lobby->figures());
    }

    /** @return iterable<string, array{mixed}> */
    public static function noFigures(): iterable
    {
        yield 'nothing' => [null];
        yield 'words' => ['over here'];
        yield 'words as what it does' => [[0, 0, 0, 0, 'come over here']];
        yield 'words as a place' => [['here', 0, 0, 0, 'stand']];
        yield 'too few' => [[0, 0, 0, 'stand']];
        yield 'too many' => [[0, 0, 0, 0, 'stand', 'come over here']];
        yield 'far away' => [[0, 0, 1e9, 0, 'stand']];
    }

    #[DataProvider('noFigures')]
    public function testAnythingElseTakesTheFigureAway(mixed $at): void
    {
        $lobby = new Lobby(0);
        $place = $lobby->enter();
        self::assertIsInt($place);
        $lobby->step($place, [0, 0, 0, 0, 'stand']);
        $lobby->moved();

        $lobby->step($place, $at);
        self::assertSame([$place => null], $lobby->moved());
    }

    public function testOnlyThoseInOpenLobbiesAreCounted(): void
    {
        $lobbies = new Lobbies();
        self::assertSame(0, $lobbies->inOpen());
        for ($people = 1; $people <= Lobby::PLACES + 1; ++$people) {
            $lobbies->enter(0);
        }
        $secret = str_repeat('a', 22);
        $lobbies->open($secret, 0);
        $lobbies->get($secret)->enter();
        self::assertSame(Lobby::PLACES + 1, $lobbies->inOpen(), 'the full one and the next one');

        $lobbies->get(1)->leave(0, 0);
        self::assertSame(Lobby::PLACES, $lobbies->inOpen());
    }

    /** @return iterable<string, array{mixed}> */
    public static function walls(): iterable
    {
        yield 'no list' => ['a wall'];
        yield 'rows by name' => [['first' => self::row('p1')]];
        yield 'a row that is none' => [['p1']];
        yield 'words as a number' => [[self::row('call me')]];
        yield 'a line break behind a number' => [[self::row("p1\n")]];
        yield 'the same number twice' => [[self::row('p1'), self::row('p1')]];
        yield 'words as a device' => [[['id' => 'p1', 'device' => 'Some Words', 'at' => [0, 0]]]];
        yield 'no place' => [[['id' => 'p1', 'device' => 'some-device']]];
        yield 'a place with three numbers' => [[['id' => 'p1', 'device' => 'some-device', 'at' => [0, 0, 0]]]];
        yield 'a place far away' => [[['id' => 'p1', 'device' => 'some-device', 'at' => [1e9, 0]]]];
        yield 'a place without end' => [[['id' => 'p1', 'device' => 'some-device', 'at' => [\INF, 0]]]];
        yield 'words as an angle' => [[self::row('p1', yaw_deg: 'left')]];
        yield 'words as a support' => [[self::row('p1', on: 'some words')]];
        yield 'words that carry it' => [[self::row('p1', fly: ['height_m' => 1, 'id' => 'Some Words'])]];
        yield 'something else' => [[self::row('p1', note: 'some words')]];
        yield 'too many' => [array_map(static fn (int $number): array => self::row("p$number"), range(1, 201))];
    }

    #[DataProvider('walls')]
    public function testNothingElseGetsThrough(mixed $rows): void
    {
        $lobby = new Lobby(0);
        try {
            $lobby->put($rows, null, 0);
            self::fail('taken');
        } catch (\InvalidArgumentException) {
            self::assertSame(0, $lobby->state(0)['revision']);
        }
    }
}
