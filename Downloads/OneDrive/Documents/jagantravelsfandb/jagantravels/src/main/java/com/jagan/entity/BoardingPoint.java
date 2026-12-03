package com.jagan.entity;

import jakarta.persistence.*;
import java.time.LocalTime;
import com.fasterxml.jackson.annotation.JsonIgnore;

@Entity
@Table(name = "boarding_points")
public class BoardingPoint {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "bus_id", nullable = false)
    @JsonIgnore
    private Bus bus;

    private String city;

    @Column(name = "boarding_point")
    private String boardingPoint;

    @Column(name = "boarding_time")
    private LocalTime boardingTime;

    @Column(name = "sequence_no")
    private int sequenceNo;

    public BoardingPoint() {}

    public BoardingPoint(Bus bus, String city, String boardingPoint, LocalTime boardingTime, int sequenceNo) {
        this.bus = bus;
        this.city = city;
        this.boardingPoint = boardingPoint;
        this.boardingTime = boardingTime;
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

    public String getBoardingPoint() {
        return boardingPoint;
    }

    public void setBoardingPoint(String boardingPoint) {
        this.boardingPoint = boardingPoint;
    }

    public LocalTime getBoardingTime() {
        return boardingTime;
    }

    public void setBoardingTime(LocalTime boardingTime) {
        this.boardingTime = boardingTime;
    }

    public int getSequenceNo() {
        return sequenceNo;
    }

    public void setSequenceNo(int sequenceNo) {
        this.sequenceNo = sequenceNo;
    }
}
