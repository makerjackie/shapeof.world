"""First P and S arrivals (minutes) for the tables in last-day/model.ts. Needs: pip install obspy"""
from obspy.taup import TauPyModel

model = TauPyModel("iasp91")
P, S = ["P", "Pdiff", "PKIKP"], ["S", "SKS", "SKIKS"]
for degrees in [5, 10, 15, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100, 110, 118, 120, 130, 140, 150, 160, 180]:
    # Past 118 degrees the faint wave bent round the core (Pdiff) is left out.
    p = [a.time for a in model.get_travel_times(0, degrees, P) if degrees <= 118 or a.name != "Pdiff"]
    s = [a.time for a in model.get_travel_times(0, degrees, S)]
    print(degrees, round(min(p) / 60, 2), round(min(s) / 60, 2))
