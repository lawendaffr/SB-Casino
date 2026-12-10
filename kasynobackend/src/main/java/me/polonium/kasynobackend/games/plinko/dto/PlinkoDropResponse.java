package me.polonium.kasynobackend.games.plinko.dto;

import java.time.LocalDateTime;
import java.util.List;

public record PlinkoDropResponse(
        Long gameId,
        long bet,
        String risk,
        int rows,
        List<String> path,
        int slotIndex,
        double multiplier,
        long payout,
        long netResult,
        String result,
        long balance,
        LocalDateTime createdAt
) {
}
