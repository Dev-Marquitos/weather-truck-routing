from django.urls import path

from .views import PlacesView, PlanView

urlpatterns = [
    path("places", PlacesView.as_view(), name="places"),
    path("plan", PlanView.as_view(), name="plan"),
]
