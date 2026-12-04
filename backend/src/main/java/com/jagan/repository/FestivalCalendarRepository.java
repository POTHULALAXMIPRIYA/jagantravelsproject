package com.jagan.repository;

import com.jagan.entity.FestivalCalendar;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.Optional;

@Repository
public interface FestivalCalendarRepository extends JpaRepository<FestivalCalendar, Long> {

    java.util.List<FestivalCalendar> findByFestivalDate(LocalDate festivalDate);

}