<?php

declare(strict_types=1);

namespace App\Tests\Web;

use App\Lobby\Lobbies;
use App\Lobby\Lobby;
use App\Lobby\Role;
use PHPUnit\Framework\TestCase;

final class LobbiesTest extends TestCase
{
    private const SECRET = 'secret-secret-secret-0';
    private const DAY = 86400;

    private static function secret(int $number): string
    {
        return sprintf('invented-secret-%06d', $number);
    }

    public function testAFullOpenLobbyIsFollowedByAnotherOne(): void
    {
        $lobbies = new Lobbies();
        for ($person = 0; $person < Lobby::PLACES; ++$person) {
            self::assertSame([1, $person], $lobbies->enter(0));
        }

        self::assertSame([2, 0], $lobbies->enter(0));
        $lobbies->get(1)->leave(5, 0);
        self::assertSame([1, 5], $lobbies->enter(0));
    }

    public function testEachKeyOpensThePrivateLobbyForItsRole(): void
    {
        $lobbies = new Lobbies();
        $keys = Lobbies::keys(self::SECRET);
        self::assertNull($lobbies->behind($keys['editor']));

        self::assertTrue($lobbies->open(self::SECRET, 0));
        self::assertSame([self::SECRET, Role::Owner], $lobbies->behind(self::SECRET));
        self::assertSame([self::SECRET, Role::Editor], $lobbies->behind($keys['editor']));
        self::assertSame([self::SECRET, Role::Player], $lobbies->behind($keys['player']));
        self::assertSame([self::SECRET, Role::Spectator], $lobbies->behind($keys['spectator']));
        self::assertNull($lobbies->behind('another-secret-0123456'));
        self::assertNull($lobbies->behind(['words']));

        self::assertCount(4, array_unique([self::SECRET, ...array_values($keys)]));
        foreach ($keys as $key) {
            self::assertMatchesRegularExpression('/^[A-Za-z0-9_-]{22}$/D', $key);
        }
    }

    public function testAnOpenedLobbyStaysTheSameOne(): void
    {
        $lobbies = new Lobbies();
        $lobbies->open(self::SECRET, 0);
        $lobby = $lobbies->get(self::SECRET);
        $lobbies->open(self::SECRET, 5);
        self::assertSame($lobby, $lobbies->get(self::SECRET));

        // Whoever says that the key for editors is a secret gets in as an editor.
        $editor = Lobbies::keys(self::SECRET)['editor'];
        $lobbies->open($editor, 5);
        self::assertSame([self::SECRET, Role::Editor], $lobbies->behind($editor));
    }

    public function testOnlyASecretOpensALobby(): void
    {
        $lobbies = new Lobbies();
        foreach ([null, 'short', self::SECRET.'x', self::SECRET."\n", 'words with spaces 1234', [self::SECRET]] as $secret) {
            self::assertFalse($lobbies->open($secret, 0));
            self::assertNull($lobbies->behind($secret));
        }
    }

    public function testTheLinksOfAClosedLobbyOpenNothingUntilItsOwnerComesBack(): void
    {
        $lobbies = new Lobbies();
        $lobbies->open(self::SECRET, 0);
        $lobbies->open(self::secret(1), 0);
        $lobbies->close(self::SECRET);
        $player = Lobbies::keys(self::SECRET)['player'];

        self::assertNull($lobbies->behind(self::SECRET));
        self::assertNull($lobbies->behind($player));
        self::assertNotNull($lobbies->behind(self::secret(1)));

        $lobbies->open(self::SECRET, 9);
        self::assertSame([self::SECRET, Role::Player], $lobbies->behind($player));
    }

    public function testWhatNobodyComesBackToIsForgotten(): void
    {
        $lobbies = new Lobbies();
        [$number, $place] = $lobbies->enter(0);
        $lobbies->open(self::SECRET, 0);
        $lobbies->get(self::SECRET)->put([['id' => 'p1', 'device' => 'some-device', 'at' => [0, 0]]], 0, 0);
        $lobbies->open(self::secret(1), 0);

        self::assertSame([], $lobbies->tick(self::DAY - 1));
        self::assertNotNull($lobbies->behind(self::SECRET));
        self::assertNull($lobbies->behind(self::secret(1)), 'nothing was built there');
        self::assertSame([$number, $place + 1], $lobbies->enter(self::DAY));
        $lobbies->tick(self::DAY);
        self::assertNull($lobbies->behind(self::SECRET));
    }

    public function testTheOpenLobbyStartsAfreshAndThePrivateOneDoesNot(): void
    {
        $lobbies = new Lobbies();
        [$number] = $lobbies->enter(0);
        $lobbies->open(self::SECRET, 0);
        $lobbies->get(self::SECRET)->enter();
        foreach ([$number, self::SECRET] as $id) {
            $lobbies->get($id)->put([['id' => 'p1', 'device' => 'some-device', 'at' => [0, 0]]], 0, 0);
        }

        self::assertSame([$number], $lobbies->tick(3600));
        self::assertCount(1, $lobbies->get(self::SECRET)->state(3600)['rows']);
    }

    public function testOfTooManyWaitingWallsTheOldestIsForgotten(): void
    {
        $lobbies = new Lobbies();
        for ($number = 0; $number <= 100; ++$number) {
            $lobbies->open(self::secret($number), $number);
            if (0 === $number) {
                // Somebody stays in the first one, so it does not wait.
                $lobbies->get(self::secret(0))->enter();
            }
        }
        self::assertNotNull($lobbies->behind(self::secret(1)));

        $lobbies->open(self::secret(101), 101);
        self::assertNotNull($lobbies->behind(self::secret(0)));
        self::assertNull($lobbies->behind(self::secret(1)));
        self::assertNotNull($lobbies->behind(self::secret(2)));
        self::assertNotNull($lobbies->behind(self::secret(101)));
    }

    public function testMovedFiguresComeWithTheirLobby(): void
    {
        $lobbies = new Lobbies();
        [$number, $place] = $lobbies->enter(0);
        $lobbies->open(self::SECRET, 0);
        $lobbies->get($number)->step($place, [0, 1, 2, 3, 'lie']);

        self::assertSame([$number => [$place => [0, 1, 2, 3, 'lie']]], iterator_to_array($lobbies->moved()));
        self::assertSame([], iterator_to_array($lobbies->moved()));
    }

    public function testRoles(): void
    {
        self::assertSame([Role::Owner, Role::Editor], array_values(array_filter(Role::cases(), static fn (Role $role): bool => $role->builds())));
        self::assertSame([Role::Spectator], array_values(array_filter(Role::cases(), static fn (Role $role): bool => !$role->isSeen())));
    }
}
