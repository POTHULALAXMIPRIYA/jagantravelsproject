package com.jagan.service;

import com.jagan.entity.DroppingPoint;
import com.jagan.repository.DroppingPointRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class DroppingPointService {

    @Autowired
    private DroppingPointRepository repository;

    public List<DroppingPoint> searchByCity(String city) {
        return repository.findByCityIgnoreCase(city.trim());
    }

    public List<DroppingPoint> searchByCityQuery(String query) {
        return repository.findByCityContainingIgnoreCase(query.trim());
    }

    public List<DroppingPoint> getByBusId(Long busId) {
        return repository.findByBusId(busId);
    }
}
