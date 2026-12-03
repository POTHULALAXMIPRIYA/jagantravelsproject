package com.jagan.service;

import com.jagan.entity.BoardingPoint;
import com.jagan.repository.BoardingPointRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class BoardingPointService {

    @Autowired
    private BoardingPointRepository repository;

    public List<BoardingPoint> searchByCity(String city) {
        return repository.findByCityIgnoreCase(city.trim());
    }

    public List<BoardingPoint> searchByCityQuery(String query) {
        return repository.findByCityContainingIgnoreCase(query.trim());
    }

    public List<BoardingPoint> getByBusId(Long busId) {
        return repository.findByBusId(busId);
    }
}
