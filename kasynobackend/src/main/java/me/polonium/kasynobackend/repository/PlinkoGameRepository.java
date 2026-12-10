package me.polonium.kasynobackend.repository;

import me.polonium.kasynobackend.entity.PlinkoGame;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PlinkoGameRepository extends JpaRepository<PlinkoGame, Long> {
    List<PlinkoGame> findByUserIdOrderByCreatedAtDescIdDesc(Long userId, Pageable pageable);
}
