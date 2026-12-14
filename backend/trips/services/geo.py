"""Small geometry helpers. Points are always (latitude, longitude) tuples."""

from math import asin, atan2, cos, degrees, radians, sin, sqrt

EARTH_RADIUS_MI = 3958.7613
METERS_PER_MILE = 1609.344
MILES_PER_DEGREE = 69.0

Point = tuple[float, float]


def distance_mi(a: Point, b: Point) -> float:
    """Great-circle distance in miles."""
    lat1, lon1, lat2, lon2 = map(radians, (*a, *b))
    h = sin((lat2 - lat1) / 2) ** 2 + cos(lat1) * cos(lat2) * sin((lon2 - lon1) / 2) ** 2
    return 2 * EARTH_RADIUS_MI * asin(sqrt(h))


def bearing_deg(a: Point, b: Point) -> float:
    """Initial compass bearing from a to b, between 0 and 360."""
    lat1, lon1, lat2, lon2 = map(radians, (*a, *b))
    y = sin(lon2 - lon1) * cos(lat2)
    x = cos(lat1) * sin(lat2) - sin(lat1) * cos(lat2) * cos(lon2 - lon1)
    return degrees(atan2(y, x)) % 360


def move(start: Point, bearing: float, miles: float) -> Point:
    """The point reached after going `miles` from `start` in a straight line."""
    lat1, lon1, course = map(radians, (*start, bearing))
    angle = miles / EARTH_RADIUS_MI
    lat2 = asin(sin(lat1) * cos(angle) + cos(lat1) * sin(angle) * cos(course))
    lon2 = lon1 + atan2(sin(course) * sin(angle) * cos(lat1), cos(angle) - sin(lat1) * sin(lat2))
    return degrees(lat2), (degrees(lon2) + 540) % 360 - 180


def decode_polyline(text: str, precision: int = 6) -> list[Point]:
    """Decode the encoded polyline format used by OSRM and Google."""
    factor = 10**precision
    points, values, value, shift = [], [0, 0], 0, 0
    axis = 0
    for char in text:
        byte = ord(char) - 63
        value |= (byte & 0x1F) << shift
        shift += 5
        if byte >= 0x20:
            continue
        values[axis] += ~(value >> 1) if value & 1 else value >> 1
        value = shift = 0
        if axis == 1:
            points.append((values[0] / factor, values[1] / factor))
        axis ^= 1
    return points


def encode_polyline(points: list[Point], precision: int = 5) -> str:
    factor = 10**precision
    out, previous = [], (0, 0)
    for point in points:
        current = (round(point[0] * factor), round(point[1] * factor))
        for new, old in zip(current, previous, strict=True):
            delta = new - old
            delta = ~(delta << 1) if delta < 0 else delta << 1
            while delta >= 0x20:
                out.append(chr((0x20 | (delta & 0x1F)) + 63))
                delta >>= 5
            out.append(chr(delta + 63))
        previous = current
    return "".join(out)


def simplify(points: list[Point], tolerance_mi: float) -> list[Point]:
    """Drop points that are closer than `tolerance_mi` to the simplified line.

    Iterative Douglas-Peucker on a local flat projection, so it is fast enough
    for coast-to-coast routes with tens of thousands of points.
    """
    if len(points) < 3:
        return list(points)
    scale = cos(radians(points[len(points) // 2][0]))
    xy = [(lon * scale * MILES_PER_DEGREE, lat * MILES_PER_DEGREE) for lat, lon in points]
    limit = tolerance_mi**2
    keep = {0, len(points) - 1}
    stack = [(0, len(points) - 1)]
    while stack:
        first, last = stack.pop()
        (ax, ay), (bx, by) = xy[first], xy[last]
        dx, dy = bx - ax, by - ay
        length = dx * dx + dy * dy
        worst, index = limit, None
        for i in range(first + 1, last):
            px, py = xy[i][0] - ax, xy[i][1] - ay
            t = min(1.0, max(0.0, (px * dx + py * dy) / length)) if length else 0.0
            error = (px - t * dx) ** 2 + (py - t * dy) ** 2
            if error > worst:
                worst, index = error, i
        if index is not None:
            keep.add(index)
            stack += [(first, index), (index, last)]
    return [points[i] for i in sorted(keep)]
