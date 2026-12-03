import pandas as pd
import numpy as np
import random
from datetime import datetime, timedelta


festivals = [
    {"name": "New Year", "date": "01-01-2026", "type": "National", "holiday": "Public Holiday", "demand_inc": 15, "price_inc": 10, "priority": "Medium"},
    {"name": "Bhogi", "date": "13-01-2026", "type": "Festival", "holiday": "Festival Holiday", "demand_inc": 30, "price_inc": 20, "priority": "High"},
    {"name": "Sankranti", "date": "14-01-2026", "type": "Festival", "holiday": "Festival Holiday", "demand_inc": 45, "price_inc": 30, "priority": "High"},
    {"name": "Kanuma", "date": "15-01-2026", "type": "Festival", "holiday": "Festival Holiday", "demand_inc": 30, "price_inc": 20, "priority": "High"},
    {"name": "Republic Day", "date": "26-01-2026", "type": "National", "holiday": "Public Holiday", "demand_inc": 20, "price_inc": 10, "priority": "Medium"},
    {"name": "Maha Shivaratri", "date": "15-02-2026", "type": "Religious", "holiday": "Festival Holiday", "demand_inc": 18, "price_inc": 10, "priority": "Medium"},
    {"name": "Holi", "date": "04-03-2026", "type": "Festival", "holiday": "Festival Holiday", "demand_inc": 35, "price_inc": 20, "priority": "High"},
    {"name": "Ugadi", "date": "19-03-2026", "type": "Festival", "holiday": "Festival Holiday", "demand_inc": 40, "price_inc": 25, "priority": "High"},
    {"name": "Ram Navami", "date": "27-03-2026", "type": "Festival", "holiday": "Festival Holiday", "demand_inc": 18, "price_inc": 10, "priority": "Medium"},
    {"name": "Good Friday", "date": "03-04-2026", "type": "Religious", "holiday": "Public Holiday", "demand_inc": 15, "price_inc": 10, "priority": "Medium"},
    {"name": "Easter", "date": "05-04-2026", "type": "Religious", "holiday": "Holiday", "demand_inc": 15, "price_inc": 10, "priority": "Low"},
    {"name": "Ambedkar Jayanti", "date": "14-04-2026", "type": "National", "holiday": "Public Holiday", "demand_inc": 15, "price_inc": 10, "priority": "Medium"},
    {"name": "May Day", "date": "01-05-2026", "type": "National", "holiday": "Public Holiday", "demand_inc": 10, "price_inc": 5, "priority": "Low"},
    {"name": "Bakrid", "date": "28-05-2026", "type": "Festival", "holiday": "Festival Holiday", "demand_inc": 20, "price_inc": 15, "priority": "Medium"},
    {"name": "Muharram", "date": "26-06-2026", "type": "Festival", "holiday": "Festival Holiday", "demand_inc": 15, "price_inc": 10, "priority": "Medium"},
    {"name": "Independence Day", "date": "15-08-2026", "type": "National", "holiday": "Public Holiday", "demand_inc": 25, "price_inc": 15, "priority": "High"},
    {"name": "Raksha Bandhan", "date": "28-08-2026", "type": "Festival", "holiday": "Festival Holiday", "demand_inc": 18, "price_inc": 10, "priority": "Medium"},
    {"name": "Krishna Janmashtami", "date": "03-09-2026", "type": "Festival", "holiday": "Festival Holiday", "demand_inc": 18, "price_inc": 10, "priority": "Medium"},
    {"name": "Ganesh Chaturthi", "date": "07-09-2026", "type": "Festival", "holiday": "Festival Holiday", "demand_inc": 40, "price_inc": 25, "priority": "High"},
    {"name": "Onam", "date": "15-09-2026", "type": "Festival", "holiday": "Festival Holiday", "demand_inc": 45, "price_inc": 30, "priority": "High"},
    {"name": "Milad-un-Nabi", "date": "26-09-2026", "type": "Religious", "holiday": "Holiday", "demand_inc": 15, "price_inc": 10, "priority": "Medium"},
    {"name": "Gandhi Jayanti", "date": "02-10-2026", "type": "National", "holiday": "Public Holiday", "demand_inc": 15, "price_inc": 10, "priority": "Medium"},
    {"name": "Dussehra", "date": "20-10-2026", "type": "Festival", "holiday": "Festival Holiday", "demand_inc": 40, "price_inc": 25, "priority": "High"},
    {"name": "Karva Chauth", "date": "29-10-2026", "type": "Festival", "holiday": "Festival Holiday", "demand_inc": 15, "price_inc": 10, "priority": "Medium"},
    {"name": "Diwali", "date": "08-11-2026", "type": "Festival", "holiday": "Festival Holiday", "demand_inc": 50, "price_inc": 35, "priority": "Critical"},
    {"name": "Christmas", "date": "25-12-2026", "type": "Religious", "holiday": "Public Holiday", "demand_inc": 30, "price_inc": 20, "priority": "High"},
    {"name": "New Year Eve", "date": "31-12-2026", "type": "National", "holiday": "Holiday", "demand_inc": 20, "price_inc": 10, "priority": "High"}
]

# Map festival dates for lookup
fest_date_map = {f["date"]: f for f in festivals}

# Routes and configurations
routes = [
    {"src": "Chennai", "dest": "Madurai", "dist": 460, "pop": "High"},
    {"src": "Chennai", "dest": "Bengaluru", "dist": 350, "pop": "Critical"},
    {"src": "Chennai", "dest": "Hyderabad", "dist": 630, "pop": "High"},
    {"src": "Mumbai", "dest": "Pune", "dist": 150, "pop": "High"},
    {"src": "Delhi", "dest": "Lucknow", "dist": 550, "pop": "Medium"},
    {"src": "Delhi", "dest": "Ludhiana", "dist": 310, "pop": "Medium"},
    {"src": "Kochi", "dest": "Thiruvananthapuram", "dist": 200, "pop": "Medium"},
    {"src": "Kolkata", "dest": "Siliguri", "dist": 560, "pop": "High"}
]

bus_types = [
    {"type": "Luxury Volvo Multi-Axle AC", "seats": 42, "fare_min": 1100, "fare_max": 1600},
    {"type": "AC Sleeper", "seats": 36, "fare_min": 850, "fare_max": 1200},
    {"type": "Non-AC Sleeper", "seats": 36, "fare_min": 600, "fare_max": 800},
    {"type": "AC Seater", "seats": 45, "fare_min": 500, "fare_max": 750},
    {"type": "Non-AC Seater", "seats": 50, "fare_min": 350, "fare_max": 500}
]

bus_names_pool = {
    "Luxury Volvo Multi-Axle AC": ["Jagan Super Premium Volvo", "Jagan Multi-Axle Club Class", "Jagan Airavat Gold Class"],
    "AC Sleeper": ["Jagan Super Luxury AC Sleeper", "Jagan Comfort AC Sleeper", "Jagan Dreamline AC Sleeper"],
    "Non-AC Sleeper": ["Jagan Express Sleeper", "Jagan Classic Sleeper", "Jagan Travel Sleeper"],
    "AC Seater": ["Jagan Hi-Tech AC Seater", "Jagan Comfort AC Seater"],
    "Non-AC Seater": ["Jagan Express Seater", "Jagan Ordinary Seater"]
}

weather_types = ["Sunny", "Cloudy", "Rainy", "Stormy"]
time_slots = ["Morning", "Afternoon", "Evening", "Night"]

start_date = datetime(2026, 1, 1)
end_date = datetime(2026, 12, 31)
delta = end_date - start_date
all_dates = [start_date + timedelta(days=i) for i in range(delta.days + 1)]

records = []
total_records = 3300

fest_dates_list = [datetime.strptime(f["date"], "%d-%m-%Y") for f in festivals]

for i in range(total_records):
   
    if i < len(festivals) * 20:
        date_obj = random.choice(fest_dates_list)
    else:
        date_obj = random.choice(all_dates)
        
    date_str = date_obj.strftime("%d-%m-%Y")
    day_of_week = date_obj.strftime("%A")
    is_weekend = "Yes" if day_of_week in ["Friday", "Saturday", "Sunday"] else "No"
    
    
    route = random.choice(routes)
    route_id = f"RT{random.randint(100, 999)}"
    
    
    b_type = random.choice(bus_types)
    bus_id = f"BUS{random.randint(1000, 9999)}"
    bus_name = random.choice(bus_names_pool[b_type["type"]])
    
    base_fare = random.randint(b_type["fare_min"], b_type["fare_max"])
    total_seats = b_type["seats"]
    
    
    if route["pop"] == "Critical":
        base_fare += 150
    elif route["pop"] == "High":
        base_fare += 80
        
    
    is_fest = "No"
    fest_name = "-"
    fest_date = "-"
    fest_priority = "-"
    fest_inc_pct = 0
    holiday_type = "-"
    
    if date_str in fest_date_map:
        is_fest = "Yes"
        f_info = fest_date_map[date_str]
        fest_name = f_info["name"]
        fest_date = f_info["date"]
        fest_priority = f_info["priority"]
        fest_inc_pct = f_info["price_inc"]
        holiday_type = f_info["holiday"]

   
    weekend_inc_pct = 0
    weekday_inc_pct = 0
    
    if day_of_week == "Monday":
        weekday_inc_pct = 0
    elif day_of_week == "Tuesday":
        weekday_inc_pct = 0
    elif day_of_week == "Wednesday":
        weekday_inc_pct = random.randint(1, 2)
    elif day_of_week == "Thursday":
        weekday_inc_pct = 2
    elif day_of_week == "Friday":
        weekend_inc_pct = random.randint(3, 5)
    elif day_of_week == "Saturday":
        weekend_inc_pct = random.randint(5, 10)
    elif day_of_week == "Sunday":
        weekend_inc_pct = random.randint(8, 15)

    
    base_occupancy = random.randint(45, 65)
    base_demand = random.randint(40, 60)
    
    if is_weekend == "Yes":
        base_occupancy += 12
        base_demand += 15
        
    if is_fest == "Yes":
        base_occupancy += 20
        base_demand += 25
        
    if route["pop"] == "Critical":
        base_occupancy += 10
        base_demand += 12
    elif route["pop"] == "High":
        base_occupancy += 5
        base_demand += 7
        
    
    occupancy_pct = min(100, max(10, base_occupancy))
    demand_score = min(100, max(10, base_demand))
    
    occupied_seats = int(round((occupancy_pct / 100.0) * total_seats))
    occupied_seats = min(total_seats, occupied_seats)
    available_seats = total_seats - occupied_seats
    
    
    occupancy_inc_pct = 0
    if occupancy_pct > 80:
        occupancy_inc_pct = 12
    elif occupancy_pct > 65:
        occupancy_inc_pct = 6
        
    
    demand_inc_pct = 0
    if demand_score > 80:
        demand_inc_pct = 10
    elif demand_score > 65:
        demand_inc_pct = 5
        
    
    search_count = int(demand_score * random.uniform(3.5, 6.0))
    booking_count = int(search_count * (occupancy_pct / 200.0))
    booking_count = min(available_seats + 5, booking_count)
    cancellation_count = random.randint(0, int(booking_count * 0.15) + 1)

   
    fuel_price_index = round(random.uniform(90.0, 110.0), 1)
    fuel_surcharge_pct = 0
    if fuel_price_index > 105:
        fuel_surcharge_pct = 3
    elif fuel_price_index > 100:
        fuel_surcharge_pct = 1
        
    weather = random.choice(weather_types)
    weather_adj_pct = 0
    if weather in ["Rainy", "Stormy"]:
        weather_adj_pct = -3 

    
    fest_inc_amount = round((base_fare * fest_inc_pct) / 100.0, 2)
    weekend_inc_amount = round((base_fare * weekend_inc_pct) / 100.0, 2)
    weekday_inc_amount = round((base_fare * weekday_inc_pct) / 100.0, 2)
    occupancy_inc_amount = round((base_fare * occupancy_inc_pct) / 100.0, 2)
    demand_inc_amount = round((base_fare * demand_inc_pct) / 100.0, 2)
    fuel_surcharge_amount = round((base_fare * fuel_surcharge_pct) / 100.0, 2)
    weather_adj_amount = round((base_fare * weather_adj_pct) / 100.0, 2)

    
    week_inc_amount = weekend_inc_amount if is_weekend == "Yes" else weekday_inc_amount

   
    final_fare = round(base_fare + fest_inc_amount + week_inc_amount + occupancy_inc_amount + demand_inc_amount + fuel_surcharge_amount + weather_adj_amount, 2)
    
    price_inc_amount = round(final_fare - base_fare, 2)
    total_pct = round((price_inc_amount / base_fare) * 100.0, 2)
    
    
    competitor_fare = round(final_fare * random.uniform(0.95, 1.05), 2)

    
    reasons = []
    if is_fest == "Yes":
        reasons.append("Festival")
    if is_weekend == "Yes":
        reasons.append("Weekend")
    
    if occupancy_inc_pct > 0:
        reasons.append("High Occupancy")
    if demand_inc_pct > 0:
        reasons.append("High Demand")
    if fuel_surcharge_pct > 0:
        reasons.append("High Fuel Cost")
    if weather_adj_pct < 0:
        reasons.append("Weather Adjustment")
        
    pricing_reason = " + ".join(reasons) if reasons else "Normal Pricing"

    
    month = date_obj.month
    if month in [5, 6]:
        season = "Summer Peak"
    elif month in [10, 11, 12]:
        season = "Winter Fest Peak"
    else:
        season = "Off-Peak"

    time_slot = random.choice(time_slots)

    records.append({
        "Route ID": route_id,
        "Bus ID": bus_id,
        "Bus Name": bus_name,
        "Source": route["src"],
        "Destination": route["dest"],
        "Travel Date": date_str,
        "Day of Week": day_of_week,
        "Is Weekend": is_weekend,
        "Is Festival": is_fest,
        "Festival Name": fest_name,
        "Festival Date": fest_date,
        "Festival Priority": fest_priority,
        "Base Fare": base_fare,
        "Total Seats": total_seats,
        "Available Seats": available_seats,
        "Occupied Seats": occupied_seats,
        "Occupancy Percentage": occupancy_pct,
        "Search Count Last Hour": search_count,
        "Booking Count Last Hour": booking_count,
        "Cancellation Count": cancellation_count,
        "Demand Score": demand_score,
        "Competitor Fare": competitor_fare,
        "Fuel Price Index": fuel_price_index,
        "Weather": weather,
        "Route Popularity": route["pop"],
        "Holiday Type": holiday_type,
        "Travel Season": season,
        "Time Slot": time_slot,
        "Bus Type": b_type["type"],
        "Festival Increase Percentage": fest_inc_pct,
        "Weekend Increase Percentage": weekend_inc_pct,
        "Weekday Increase Percentage": weekday_inc_pct,
        "Occupancy Increase Percentage": occupancy_inc_pct,
        "Demand Increase Percentage": demand_inc_pct,
        "Fuel Surcharge Percentage": fuel_surcharge_pct,
        "Weather Adjustment Percentage": weather_adj_pct,
        "Total Price Increase Percentage": total_pct,
        "Price Increase Amount": price_inc_amount,
        "Final Fare": final_fare,
        "Pricing Reason": pricing_reason
    })


new_df = pd.DataFrame(records)


new_df["Parsed Date"] = pd.to_datetime(new_df["Travel Date"], format="%d-%m-%Y")
new_df = new_df.sort_values(by="Parsed Date").drop(columns=["Parsed Date"])


new_df.to_excel('Final_Dynamic_Pricing_Dataset_DDMMYYYY.xlsx', index=False)
new_df.to_excel('Final_Dynamic_Pricing_Dataset.xlsx', index=False)


json_records = []
for idx, row in new_df.iterrows():
    json_records.append({
        "booking_id": f"BKG{idx+1:05d}",
        "travel_date": row["Travel Date"],
        "source": row["Source"],
        "destination": row["Destination"],
        "bus_type": row["Bus Type"],
        "base_fare": int(row["Base Fare"]),
        "festival": "" if row["Festival Name"] == "-" else row["Festival Name"],
        "festival_priority": "" if row["Festival Priority"] == "-" else row["Festival Priority"],
        "festival_state": "All India" if row["Is Festival"] == "Yes" else "",
        "festival_increase_pct": int(row["Festival Increase Percentage"]),
        "day": row["Day of Week"],
        "weekend_increase_pct": int(row["Weekend Increase Percentage"] if row["Is Weekend"] == "Yes" else row["Weekday Increase Percentage"]),
        "occupancy_pct": int(row["Occupancy Percentage"]),
        "available_seats": int(row["Available Seats"]),
        "search_count_last_hour": int(row["Search Count Last Hour"]),
        "bookings_last_hour": int(row["Booking Count Last Hour"]),
        "cancellations_last_hour": int(row["Cancellation Count"]),
        "repeat_booking_attempts": random.randint(1, 15),
        "same_user_cancellations": random.randint(0, 2),
        "suspicious_activity_score": random.randint(5, 95),
        "route_popularity": row["Route Popularity"],
        "fuel_price_index": float(row["Fuel Price Index"]),
        "weather": row["Weather"],
        "competitor_fare": float(row["Competitor Fare"]),
        "booking_lead_days": random.randint(1, 30),
        "demand_score": int(row["Demand Score"]),
        "final_fare": int(row["Final Fare"]),
        "increase_percentage": float(row["Total Price Increase Percentage"])
    })

import json
json_str = json.dumps(json_records, indent=2)


with open('jagantravels/src/main/resources/dynamic_pricing.json', 'w') as f:
    f.write(json_str)

with open('jagantravel/jagantravels/jagantravels/public/dynamic_pricing.json', 'w') as f:
    f.write(json_str)

print("Generated and saved 3000+ dynamic pricing dataset records successfully in Excel and JSON formats!")
