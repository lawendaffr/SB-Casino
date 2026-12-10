package me.polonium.kasynobackend.games.plinko.dto;

import me.polonium.kasynobackend.entity.PlinkoRisk;

public record PlinkoDropRequest(Long bet, PlinkoRisk risk, Integer rows) {
}
