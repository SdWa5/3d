"""How loud every type plays from 20 to 300 Hz, calculated from its cut. `ranges.py` draws it.

The air of the box becomes a network. A chamber is a spring, a port or a horn is a row of short pipes with the widths
that the cut has along the way of the sound, and every opening plays into the half space in front of the box. The cone
drives the air on both of its sides. All types hold the same driver and get the same voltage, so their curves compare.
Sound travels along the ways only, which holds as long as its wavelength is long compared with their width. That ends
at about 300 Hz.

    python response.py [TYPE…]    prints the range of every type and its mean level in it
"""

import sys
from dataclasses import dataclass, field
from itertools import pairwise

import numpy as np
import shapely
from shapely import LineString, Point, box
from shapes import PANEL, drivers, load, names, pieces, placed, shapes, spans

SOUND = 343.0
AIR = 1.204
VOLTS = 2.83
# What the wood and the joints take from the sound in a chamber and along a way.
CHAMBER_LOSS, WAY_LOSS = 0.07, 0.01
FREQUENCIES = np.geomspace(20, 300, 189)
# A box plays where its level is at most this many dB below that of its loudest note.
DROP = 10
# Length of the pipes along a way, and of the grid that measures how wide the cut is there, in millimetres.
STEP, GRID, SMOOTH = 20, 4, 4


@dataclass(frozen=True)
class Driver:
    """The parameters of a driver as its data sheet gives them, in SI units."""

    resonance: float
    resistance: float
    inductance: float
    force: float
    mass: float
    losses: float
    area: float
    litres: float

    def impedance(self, omega):
        """What holds the cone back, as an acoustic impedance, with the brake of the motor in it."""
        # The sheet weighs the cone with the air that moves along in the open, and the network adds the air by itself.
        air = 8 / 3 * AIR * np.sqrt(self.area / np.pi) ** 3
        spring = self.mass * (2 * np.pi * self.resonance) ** 2
        resistance = 2 * np.pi * self.resonance * self.mass / self.losses
        moving = resistance + 1j * omega * (self.mass - air) + spring / (1j * omega)

        return (moving + self.force ** 2 / self.coil(omega)) / self.area ** 2

    def coil(self, omega):
        return self.resistance + 1j * omega * self.inductance

    def pressure(self, omega):
        return self.force * VOLTS / self.coil(omega) / self.area


# Eighteen Sound 18NLW9601, https://www.eighteensound.it/en/products/lf-driver/18-0/8/18NLW9601
DRIVER = Driver(resonance=39, resistance=4.7, inductance=2.19e-3, force=31, mass=0.275, losses=5.7, area=0.113,
                litres=7)


@dataclass
class Network:
    """The air as places with one pressure each, and what lies between them."""

    front: str
    rear: str
    chambers: dict = field(default_factory=dict)
    ways: list = field(default_factory=list)
    cones: list = field(default_factory=list)
    openings: dict = field(default_factory=dict)


def piston(omega, area):
    """What the air in front of an opening in a wall puts against the sound, as an acoustic impedance."""
    nodes, weights = np.polynomial.legendre.leggauss(48)
    angle, weights = (nodes + 1) * np.pi / 4, weights * np.pi / 4
    size = 2 * omega / SOUND * np.sqrt(area / np.pi)
    integral = np.exp(-1j * np.outer(size, np.cos(angle))) @ (np.sin(angle) ** 2 * weights)

    return AIR * SOUND / area * (1 - 4 / np.pi * integral)


def outside(omega, openings):
    """The admittance of the air in front of the box between all of its openings, which also feel each other."""
    count = len(openings)
    impedance = np.empty((len(omega), count, count), dtype=complex)
    for row, (area, place) in enumerate(openings):
        for column, (_, other) in enumerate(openings):
            if row == column:
                impedance[:, row, column] = piston(omega, area)
            else:
                apart = abs(place - other)
                impedance[:, row, column] = 1j * omega * AIR * np.exp(-1j * omega / SOUND * apart) / (2 * np.pi * apart)

    return np.linalg.inv(impedance)


def way(omega, slices):
    """A row of pipes, each with its length and area, as the admittance between its two ends."""
    chain = np.broadcast_to(np.eye(2, dtype=complex), (len(omega), 2, 2))
    wave = omega / SOUND * (1 - 1j * WAY_LOSS)
    for length, area in slices:
        own = AIR * SOUND / area
        cosine, sine = np.cos(wave * length), 1j * np.sin(wave * length)
        chain = chain @ np.array([[cosine, own * sine], [sine / own, cosine]]).transpose(2, 0, 1)
    (a, b), (_, d) = chain.transpose(1, 2, 0)

    return np.array([[d / b, -1 / b], [-1 / b, a / b]]).transpose(2, 0, 1)


def solve(network, driver=DRIVER, frequencies=FREQUENCIES):
    """The level at 1 m, how far the cone moves and what power goes in and out, at every frequency."""
    omega = 2 * np.pi * np.asarray(frequencies, dtype=float)
    places = {name: index for index, name in enumerate(dict.fromkeys([
        network.front, network.rear, *network.chambers, *(end for start, end, _ in network.ways),
        *(start for start, _, _ in network.ways), *(end for _, end, _, _, _ in network.cones), *network.openings,
    ]))}
    matrix = np.zeros((len(omega), len(places), len(places)), dtype=complex)

    def between(ends, admittance):
        index = [places[end] for end in ends]
        matrix[np.ix_(range(len(omega)), index, index)] += admittance

    for name, volume in network.chambers.items():
        between([name], (1j * omega * volume / (AIR * SOUND ** 2) * (1 - 1j * CHAMBER_LOSS))[:, None, None])
    for start, end, slices in network.ways:
        between([start, end], way(omega, slices))
    line = np.array([[1, -1], [-1, 1]])
    for start, end, area, mass, spring in network.cones:
        hold = (1j * omega * mass + spring / (1j * omega) + 0.02 * np.sqrt(mass * spring)) / area ** 2
        between([start, end], line / hold[:, None, None])
    air = outside(omega, list(network.openings.values()))
    between(network.openings, air)
    held = driver.impedance(omega)
    between([network.rear, network.front], line / held[:, None, None])

    source = np.zeros((len(omega), len(places)), dtype=complex)
    source[:, places[network.front]] += driver.pressure(omega) / held
    source[:, places[network.rear]] -= driver.pressure(omega) / held
    pressure = np.linalg.solve(matrix, source[..., None])[..., 0]

    front, rear = (pressure[:, places[side]] for side in (network.front, network.rear))
    cone = (driver.pressure(omega) - front + rear) / held
    mouths = pressure[:, [places[name] for name in network.openings]]
    flow = (air @ mouths[..., None])[..., 0]
    current = (VOLTS - driver.force * cone / driver.area) / driver.coil(omega)

    return {
        "level": 20 * np.log10(np.abs(omega * AIR * flow.sum(axis=1) / (2 * np.pi)) / 20e-6),
        "excursion": np.abs(cone) / omega / driver.area * np.sqrt(2),
        "impedance": VOLTS / current,
        "power_in": (VOLTS * current.conj()).real,
        "power_heat": np.abs(current) ** 2 * driver.resistance,
        "power_out": (mouths * flow.conj()).sum(axis=1).real,
    }


@dataclass(frozen=True)
class Range:
    """From which to which note a box plays, and its mean level in between. Without a `high` it goes on above 300 Hz."""

    low: float
    high: float | None
    level: float

    def __str__(self):
        ends = [str(round(hz) if hz < 100 else 5 * round(hz / 5)) if hz else "over 300" for hz in (self.low, self.high)]

        return " to ".join(ends) + " Hz"


def reach(level, frequencies=FREQUENCIES):
    """The range around the loudest note. A hole that is deeper than the drop ends it."""
    top = int(np.argmax(level))
    under = np.flatnonzero(level < level[top] - DROP)

    def crossed(index):
        share = (level[top] - DROP - level[index]) / (level[index + 1] - level[index])

        return float(frequencies[index] * (frequencies[index + 1] / frequencies[index]) ** share)

    before, after = under[under < top], under[under > top]
    first, last = before[-1] + 1 if before.size else 0, after[0] if after.size else len(level)

    return Range(crossed(first - 1) if before.size else frequencies[0], crossed(last - 1) if after.size else None,
                 float(level[first:last].mean()))


def level_of(name):
    """The level of a type at every frequency."""
    data = load(name)

    return solve(network(data, shapes(data)))["level"]


class Ways:
    """A part of the air as rows of short pipes along the ways through it."""

    def __init__(self, shape, lines, width):
        """Every point of the cut belongs to the pipe that is nearest to it on a way around the panels."""
        left, low, right, high = shape.bounds
        self.corner = np.array([left, low]) - GRID
        x, y = np.meshgrid(np.arange(left - GRID / 2, right + GRID, GRID), np.arange(low - GRID / 2, high + GRID, GRID))
        empty = shapely.contains_xy(shape, x, y)
        self.pipe = np.full(empty.shape, -1)

        self.lines, first = [], 0
        for line in lines:
            count = max(1, round(line.length / STEP))
            for place in np.arange(0, line.length, GRID / 2):
                self.pipe[self.cell(line.interpolate(place))] = first + int(place / line.length * count)
            self.lines.append((first, count, line.length / count / 1000))
            first += count
        step = 0
        while self.spread(empty & (self.pipe < 0), step % 2).any():
            step += 1

        self.volumes = np.bincount(self.pipe[empty & (self.pipe >= 0)], minlength=first) * (GRID / 1000) ** 2 * width

    def cell(self, point):
        column, row = ((np.array([point.x, point.y]) - self.corner) / GRID).astype(int)

        return row, column

    def spread(self, empty, corners):
        """Hands the pipe of every point to its empty neighbours, and tells which of them it reached."""
        before, reached = self.pipe.copy(), np.zeros_like(empty)
        for aside in ((0, 1), (1, 0), (0, -1), (-1, 0)) + ((1, 1), (1, -1), (-1, 1), (-1, -1)) * corners:
            from_there = np.roll(before, aside, (0, 1))
            new = empty & ~reached & (from_there >= 0)
            self.pipe[new], reached = from_there[new], reached | new

        return reached

    def pipes(self, index):
        """The pipes of one way, each with its length and area."""
        first, count, length = self.lines[index]
        # Behind a corner lies air that no wave passes, so the widths are the mean over a hand's breadth on both sides.
        volumes = np.pad(self.volumes[first:first + count], SMOOTH, mode="symmetric")
        smooth = np.convolve(volumes, np.full(2 * SMOOTH + 1, 1 / (2 * SMOOTH + 1)), "valid")

        return [(length, volume / length) for volume in smooth]


def network(data, parts, driver=DRIVER):
    """The network of a box, read off its cut."""
    across, behind = spans(data)
    width = (behind - 2 * PANEL) / 1000
    inside = box(0, 0, data["depth"], across)
    if "shared" in data:
        low, high = data["openings"]["front"][0]
        inside -= box(data["shared"], low, data["depth"], high)
    motor, *passive = sorted(drivers(data), key=lambda one: "passive" in one)
    at, faces = np.array(motor["at"]), np.array(motor["faces"]) / np.hypot(*motor["faces"])
    result = Network("Cone", "Cone")
    cone = placed(box(0, -2 * GRID, 0.48 * motor["inch"] * 25.4, 2 * GRID), at, faces)
    left_by = {path["by"] for path in parts["paths"]}
    lines = [part for part in parts["air"] if part["kind"] in ("horn", "front") and part["name"] in left_by]

    def mouth(place):
        """The opening in the front that a way leaves by."""
        low, high = min(data["openings"]["front"], key=lambda span: abs(sum(span) / 2 - place))
        name = f"mouth at {(low + high) / 2:.0f}"
        result.openings[name] = ((high - low) / 1000 * width, (low + high) / 2000)

        return name

    entries = {}
    for side, sign in (("rear", -1), ("front", 1)):
        beside = Point(at + sign * 30 * faces)
        part = next((part for part in parts["air"] if part["wall"].contains(beside)), None)
        if part is None:
            result.openings["Cone"] = (driver.area, at[1] / 1000)
        elif part in lines:
            setattr(result, side, side)
            entries[side] = (part["name"], beside)
        else:
            setattr(result, side, part["name"])
            result.chambers[part["name"]] = part["wall"].area / 1e6 * width - driver.litres / 1000 * (side == "rear")

    for one in passive:
        area, spring = driver.area * (one["inch"] / motor["inch"]) ** 2, (2 * np.pi * one["passive"]["resonance"]) ** 2
        result.openings["Passive radiator"] = (area, one["at"][1] / 1000)
        result.cones.append((result.rear, "Passive radiator", area, one["passive"]["mass"],
                             one["passive"]["mass"] * spring))

    for piece in (piece for part in parts["air"] if part["kind"] == "port" for piece in pieces(part["wall"])):
        left, low, right, high = piece.bounds
        area = (high - low) / 1000 * width
        chamber = min((part for part in parts["air"] if part["name"] in result.chambers),
                      key=lambda part: part["wall"].distance(piece))
        # The air beyond the inner end moves along. The outer end has it in the impedance of its opening.
        length = (right - left) / 1000 + 0.85 * np.sqrt(area / np.pi)
        result.ways.append((chamber["name"], mouth((low + high) / 2), [(length, area)]))

    for part in lines:
        middles = [LineString(path.get("line", path["way"])) & inside for path in parts["paths"]
                   if path["by"] == part["name"]]
        ways = Ways((part["wall"] & inside) - cone, middles, width)
        for index, middle in enumerate(middles):
            first, count, _ = ways.lines[index]
            ends = sorted((ways.pipe[ways.cell(point)] - first, side)
                          for side, (name, point) in entries.items() if name == part["name"])
            # Two ways that start together share the middle of the cone, and only one of them holds its cell.
            ends = [(max(place, 0) if place < count else 0, side) for place, side in ends]
            ends.append((count, "join" if "shared" in data else mouth(middle.coords[-1][1])))
            if ends[0][0]:
                ends.insert(0, (0, f"end of {part['name']}"))
            pipes = ways.pipes(index)
            for (start, before), (stop, after) in pairwise(ends):
                result.ways.append((before, after, pipes[start:stop]))
    if "shared" in data:
        name = mouth(0)
        result.ways.append(("join", name, [((data["depth"] - data["shared"]) / 1000, result.openings[name][0])]))

    return result


if __name__ == "__main__":
    for name in sys.argv[1:] or names():
        found = reach(level_of(name))
        print(f"{name:22} {str(found):20} {found.level:.0f} dB")
