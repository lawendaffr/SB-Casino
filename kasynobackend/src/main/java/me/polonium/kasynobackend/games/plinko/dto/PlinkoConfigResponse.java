package me.polonium.kasynobackend.games.plinko.dto;

import java.util.List;
import java.util.Map;

public record PlinkoConfigResponse(
        boolean enabled,
        long maxBet,
        List<Integer> supportedRows,
        Map<String, Map<Integer, List<Double>>> multipliers
) {
}
