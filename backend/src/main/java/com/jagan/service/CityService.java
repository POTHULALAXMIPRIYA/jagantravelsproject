package com.jagan.service;

import com.jagan.repository.BusRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class CityService {

    @Autowired
    private BusRepository busRepository;

    public List<String> getAllCities() {
        return busRepository.findAllDistinctCities();
    }
}