from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import PlaceQuerySerializer, TripSerializer
from .services.places import search_places
from .services.planner import make_plan


def cached_response(data, seconds: int) -> Response:
    """Only good answers get this header, so the browser and the CDN never keep an error."""
    return Response(data, headers={"Cache-Control": f"public, max-age={seconds}, s-maxage={seconds}"})


class PlacesView(APIView):
    """GET /api/places?q=chicago"""

    def get(self, request: Request) -> Response:
        query = PlaceQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        return cached_response(search_places(query.validated_data["q"]), seconds=24 * 3600)


class PlanView(APIView):
    """GET /api/plan?origin=41.88,-87.63&destination=39.74,-104.99&departure=2026-12-15T08:00&load=42000

    It is a GET because it changes nothing, and so the answer can be cached.
    """

    def get(self, request: Request) -> Response:
        serializer = TripSerializer(data=request.query_params)
        serializer.is_valid(raise_exception=True)
        return cached_response(make_plan(serializer.to_trip()), seconds=10 * 60)
