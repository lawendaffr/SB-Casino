package me.polonium.kasynobackend.games.plinko;

import me.polonium.kasynobackend.entity.PlinkoRisk;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public final class PlinkoPaytable {

    public static final List<Integer> SUPPORTED_ROWS = List.of(8, 12, 16);

    private static final Map<PlinkoRisk, Map<Integer, List<Integer>>> MULTIPLIER_BPS = Map.of(
            PlinkoRisk.LOW, Map.of(
                    8, List.of(560, 210, 110, 100, 50, 100, 110, 210, 560),
                    12, List.of(1000, 300, 160, 140, 110, 100, 50, 100, 110, 140, 160, 300, 1000),
                    16, List.of(1600, 900, 200, 140, 140, 120, 110, 100, 50, 100, 110, 120, 140, 140, 200, 900, 1600)
            ),
            PlinkoRisk.MEDIUM, Map.of(
                    8, List.of(1300, 300, 130, 70, 40, 70, 130, 300, 1300),
                    12, List.of(3300, 1100, 400, 200, 110, 60, 30, 60, 110, 200, 400, 1100, 3300),
                    16, List.of(11000, 4100, 1000, 500, 300, 150, 100, 50, 30, 50, 100, 150, 300, 500, 1000, 4100, 11000)
            ),
            PlinkoRisk.HIGH, Map.of(
                    8, List.of(2900, 400, 150, 30, 20, 30, 150, 400, 2900),
                    12, List.of(17000, 2400, 810, 200, 70, 20, 20, 20, 70, 200, 810, 2400, 17000),
                    16, List.of(100000, 13000, 2600, 900, 400, 200, 20, 20, 20, 20, 20, 200, 400, 900, 2600, 13000, 100000)
            )
    );

    private PlinkoPaytable() {
    }

    public static List<Integer> getMultipliersBps(PlinkoRisk risk, int rows) {
        if (risk == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Risk level must be LOW, MEDIUM, or HIGH");
        }
        Map<Integer, List<Integer>> byRows = MULTIPLIER_BPS.get(risk);
        if (byRows == null || !byRows.containsKey(rows)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Rows must be 8, 12, or 16");
        }
        return byRows.get(rows);
    }

    public static Map<String, Map<Integer, List<Double>>> asDecimalTable() {
        Map<String, Map<Integer, List<Double>>> result = new LinkedHashMap<>();
        for (PlinkoRisk risk : PlinkoRisk.values()) {
            Map<Integer, List<Double>> rowMap = new LinkedHashMap<>();
            for (Integer rows : SUPPORTED_ROWS) {
                List<Double> decimals = MULTIPLIER_BPS.get(risk).get(rows).stream()
                        .map(bps -> bps / 100.0)
                        .toList();
                rowMap.put(rows, decimals);
            }
            result.put(risk.name(), rowMap);
        }
        return result;
    }
}
