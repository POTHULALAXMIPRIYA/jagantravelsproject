package com.jagan.repository;

import com.jagan.entity.FestivalCalendar;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;

@Repository
public interface FestivalCalendarRepository extends JpaRepository<FestivalCalendar, Long> {

    List<FestivalCalendar> findByFestivalDate(LocalDate festivalDate);

    List<FestivalCalendar> findAllByOrderByFestivalDateAscIdAsc();
}
