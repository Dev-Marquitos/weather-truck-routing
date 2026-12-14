"""Checks what the user sends."""

from datetime import datetime, timedelta

from rest_framework import serializers

from .services.geo import distance_mi
from .services.planner import Trip

MIN_TRIP_MI, MAX_TRIP_MI = 2, 3_000
FORECAST_DAYS = 14


class PointField(serializers.Field):
    """A "latitude,longitude" text."""

    def to_internal_value(self, data):
        try:
            lat, lon = (round(float(part), 5) for part in data.split(","))
        except (AttributeError, ValueError):
            raise serializers.ValidationError("Use the format latitude,longitude.") from None
        if not (-85 <= lat <= 85 and -180 <= lon <= 180):
            raise serializers.ValidationError("These coordinates are not on the map.")
        return lat, lon


class TripSerializer(serializers.Serializer):
    origin = PointField()
    destination = PointField()
    departure = serializers.DateTimeField(input_formats=["%Y-%m-%dT%H:%M"])  # Local time at the origin
    load = serializers.IntegerField(min_value=0, max_value=80_000)
    interval = serializers.ChoiceField(choices=[10, 25, 50], default=25)

    def validate_departure(self, value: datetime) -> datetime:
        local = value.replace(tzinfo=None)  # The time zone comes later, with the forecast of the origin
        if local > datetime.now() + timedelta(days=FORECAST_DAYS):
            raise serializers.ValidationError(f"The forecast reaches {FORECAST_DAYS} days from today.")
        return local

    def validate(self, data):
        straight = distance_mi(data["origin"], data["destination"])
        if not MIN_TRIP_MI <= straight <= MAX_TRIP_MI:
            message = f"It must be between {MIN_TRIP_MI} and {MAX_TRIP_MI:,} miles from the origin."
            raise serializers.ValidationError({"destination": message})
        return data

    def to_trip(self) -> Trip:
        data = self.validated_data
        return Trip(data["origin"], data["destination"], data["departure"], data["load"], data["interval"])


class PlaceQuerySerializer(serializers.Serializer):
    q = serializers.CharField(min_length=2, max_length=100)
