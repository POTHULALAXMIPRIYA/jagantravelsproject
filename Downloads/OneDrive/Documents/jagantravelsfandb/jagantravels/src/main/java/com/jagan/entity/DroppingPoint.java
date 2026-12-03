package com.jagan.entity;

import jakarta.persistence.*;
import java.time.LocalTime;
import com.fasterxml.jackson.annotation.JsonIgnore;

@Entity
@Table(name = "dropping_points")
public class DroppingPoint {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "bus_id", nullable = false)
    @JsonIgnore
    private Bus bus;

    private String city;

    @Column(name = "dropping_point")
    private String droppingPoint;

    @Column(name = "dropping_time")
    private LocalTime droppingTime;

    @Column(name = "sequence_no")
    private int sequenceNo;

    public DroppingPoint() {}

    public DroppingPoint(Bus bus, String city, String droppingPoint, LocalTime droppingTime, int sequenceNo) {
        this.bus = bus;
        this.city = city;
        this.droppingPoint = droppingPoint;
        this.droppingTime = droppingTime;
        this.sequenceNo = sequenceNo;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Bus getBus() {
        return bus;
    }

    public void setBus(Bus bus) {
        this.bus = bus;
    }

    public String getCity() {
        return city;
    }

    public void setCity(String city) {
        this.city = city;
    }

    public String getDroppingPoint() {
        return droppingPoint;
    }

    public void setDroppingPoint(String droppingPoint) {
        this.droppingPoint = droppingPoint;
    }

    public LocalTime getDroppingTime() {
        return droppingTime;
    }

    public void setDroppingTime(LocalTime droppingTime) {
        this.droppingTime = droppingTime;
    }

    public int getSequenceNo() {
        return sequenceNo;
    }

    public void setSequenceNo(int sequenceNo) {
        this.sequenceNo = sequenceNo;
    }
}
